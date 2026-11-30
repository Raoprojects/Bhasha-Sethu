import type { TranscriptSegment } from "./types";

export interface YouTubeMetadataResult {
  valid: boolean;
  videoId?: string;
  canonicalUrl?: string;
  title?: string;
  authorName?: string;
  thumbnailUrl?: string;
  captionsAvailable: boolean;
  captionLanguage?: string;
  segments: TranscriptSegment[];
  fullText: string;
  error?: string;
  errorCode?: "INVALID_URL" | "PRIVATE_OR_UNAVAILABLE" | "NO_CAPTIONS" | "NETWORK_ERROR";
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      if (url.pathname === "/watch") {
        const id = url.searchParams.get("v");
        return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length >= 2 && ["shorts", "embed", "live"].includes(parts[0])) {
        const id = parts[1];
        return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)));
}

function extractJsonArrayAfterKey(source: string, key: string): string | null {
  const keyIdx = source.indexOf(key);
  if (keyIdx === -1) return null;
  const startIdx = source.indexOf("[", keyIdx + key.length);
  if (startIdx === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIdx; i < source.length; i++) {
    const ch = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === "[") depth++;
      else if (ch === "]") {
        depth--;
        if (depth === 0) {
          return source.slice(startIdx, i + 1);
        }
      }
    }
  }
  return null;
}

function stripCaptionTags(raw: string): string {
  return decodeHtmlEntities(
    raw.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function parseYouTubeCaptionPayload(
  payload: string,
  isAsr: boolean
): TranscriptSegment[] {
  const trimmed = payload.trim();
  if (!trimmed) return [];
  const confidence = isAsr ? 0.82 : 0.96;

  // Handle YouTube json3 caption format if returned
  if (trimmed.startsWith("{")) {
    try {
      const json = JSON.parse(trimmed) as {
        events?: Array<{
          tStartMs?: number;
          dDurationMs?: number;
          segs?: Array<{ utf8?: string }>;
        }>;
      };
      const segments: TranscriptSegment[] = [];
      let idx = 1;
      for (const ev of json.events || []) {
        if (typeof ev.tStartMs !== "number" || !Array.isArray(ev.segs)) continue;
        const rawText = ev.segs
          .map((s) => s.utf8 || "")
          .join("")
          .replace(/\s+/g, " ")
          .trim();
        if (!rawText) continue;
        const start = Number((ev.tStartMs / 1000).toFixed(2));
        const dur = typeof ev.dDurationMs === "number" ? ev.dDurationMs / 1000 : 2;
        segments.push({
          id: `yt-${idx++}`,
          start,
          end: Number((start + dur).toFixed(2)),
          text: rawText,
          confidence,
        });
      }
      if (segments.length > 0) return segments;
    } catch {
      // Fall through to XML parsers
    }
  }

  const segments: TranscriptSegment[] = [];
  const textRegex = /<text start="([\d.]+)"(?:\s+dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let m: RegExpExecArray | null;
  let idx = 1;
  while ((m = textRegex.exec(payload)) !== null) {
    const start = Number(m[1]);
    const dur = m[2] ? Number(m[2]) : 2;
    const rawText = stripCaptionTags(m[3]);
    if (rawText) {
      segments.push({
        id: `yt-${idx++}`,
        start,
        end: Number((start + dur).toFixed(2)),
        text: rawText,
        confidence,
      });
    }
  }
  if (segments.length > 0) return segments;

  // Fallback for YouTube srv3 (<p t="ms" d="ms">...<s>...</s>...</p>) format
  const srv3Regex = /<p\b([^>]*)>([\s\S]*?)<\/p>/g;
  while ((m = srv3Regex.exec(payload)) !== null) {
    const attrs = m[1];
    const tMatch = attrs.match(/\bt="(\d+)"/);
    if (!tMatch) continue;
    const dMatch = attrs.match(/\bd="(\d+)"/);
    const start = Number((Number(tMatch[1]) / 1000).toFixed(2));
    const dur = dMatch ? Number(dMatch[1]) / 1000 : 2;
    const rawText = stripCaptionTags(m[2]);
    if (rawText) {
      segments.push({
        id: `yt-${idx++}`,
        start,
        end: Number((start + dur).toFixed(2)),
        text: rawText,
        confidence,
      });
    }
  }

  return segments;
}

interface RawCaptionTrack {
  baseUrl: string;
  languageCode: string;
  name?: { simpleText?: string };
  kind?: string;
}

async function fetchInnerTubeCaptionTracks(
  videoId: string
): Promise<RawCaptionTrack[] | null> {
  try {
    const res = await fetch(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "ANDROID",
              clientVersion: "20.10.38",
            },
          },
          videoId,
        }),
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      captions?: {
        playerCaptionsTracklistRenderer?: {
          captionTracks?: RawCaptionTrack[];
        };
      };
    };
    const tracks = data.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    return Array.isArray(tracks) && tracks.length > 0 ? tracks : null;
  } catch {
    return null;
  }
}

async function fetchHtmlCaptionTracks(
  canonicalUrl: string
): Promise<RawCaptionTrack[] | null> {
  try {
    const watchRes = await fetch(canonicalUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!watchRes.ok) return null;
    const html = await watchRes.text();
    const captionTracksJson = extractJsonArrayAfterKey(html, '"captionTracks":');
    if (!captionTracksJson) return null;
    const tracks = JSON.parse(captionTracksJson) as RawCaptionTrack[];
    return Array.isArray(tracks) && tracks.length > 0 ? tracks : null;
  } catch {
    return null;
  }
}

async function downloadAndParseTrack(
  track: RawCaptionTrack
): Promise<TranscriptSegment[]> {
  const isAsr = track.kind === "asr";
  const candidateUrls = [track.baseUrl];
  if (!track.baseUrl.includes("fmt=json3")) {
    const urlObj = new URL(track.baseUrl);
    urlObj.searchParams.set("fmt", "json3");
    candidateUrls.push(urlObj.toString());
  }

  for (const url of candidateUrls) {
    try {
      const captionRes = await fetch(url, {
        signal: AbortSignal.timeout(10000),
      });
      if (!captionRes.ok) continue;
      const payload = await captionRes.text();
      if (!payload.trim()) continue;
      const parsed = parseYouTubeCaptionPayload(payload, isAsr);
      if (parsed.length > 0) return parsed;
    } catch {
      // Try next candidate URL
    }
  }
  return [];
}

export async function fetchYouTubeInfo(
  rawUrl: string,
  preferredLang = "auto"
): Promise<YouTubeMetadataResult> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    return {
      valid: false,
      captionsAvailable: false,
      segments: [],
      fullText: "",
      error: "Please enter a valid YouTube video URL (youtube.com/watch?v=... or youtu.be/...).",
      errorCode: "INVALID_URL",
    };
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      { next: { revalidate: 0 }, signal: AbortSignal.timeout(10000) }
    );

    if (!oembedRes.ok) {
      return {
        valid: true,
        videoId,
        canonicalUrl,
        captionsAvailable: false,
        segments: [],
        fullText: "",
        error:
          oembedRes.status === 401 || oembedRes.status === 403 || oembedRes.status === 404
            ? "This YouTube video is private, unavailable, or embedding is restricted."
            : `YouTube metadata request failed (HTTP ${oembedRes.status}).`,
        errorCode: "PRIVATE_OR_UNAVAILABLE",
      };
    }

    const oembed = (await oembedRes.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };

    const title = oembed.title || `YouTube Video (${videoId})`;
    const thumbnailUrl =
      oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    // Prefer InnerTube Android player captionTracks (watch-page baseUrl often returns 0 bytes without session POT)
    const tracks =
      (await fetchInnerTubeCaptionTracks(videoId)) ||
      (await fetchHtmlCaptionTracks(canonicalUrl));

    if (!tracks || tracks.length === 0) {
      return {
        valid: true,
        videoId,
        canonicalUrl,
        title,
        authorName: oembed.author_name,
        thumbnailUrl,
        captionsAvailable: false,
        segments: [],
        fullText: "",
        error:
          "No public captions or subtitles are available for this video. You can still upload the audio/video file directly in Upload Material.",
        errorCode: "NO_CAPTIONS",
      };
    }

    const selectedTrack =
      (preferredLang !== "auto"
        ? tracks.find((t) => t.languageCode?.startsWith(preferredLang))
        : undefined) ||
      tracks.find((t) => t.kind !== "asr") ||
      tracks[0];

    const segments = await downloadAndParseTrack(selectedTrack);

    if (segments.length === 0) {
      return {
        valid: true,
        videoId,
        canonicalUrl,
        title,
        authorName: oembed.author_name,
        thumbnailUrl,
        captionsAvailable: false,
        segments: [],
        fullText: "",
        error: "Caption track was found but contained no readable text.",
        errorCode: "NO_CAPTIONS",
      };
    }

    return {
      valid: true,
      videoId,
      canonicalUrl,
      title,
      authorName: oembed.author_name,
      thumbnailUrl,
      captionsAvailable: true,
      captionLanguage: selectedTrack.languageCode || "en",
      segments,
      fullText: segments.map((s) => s.text).join(" "),
    };
  } catch (err) {
    return {
      valid: true,
      videoId,
      canonicalUrl,
      captionsAvailable: false,
      segments: [],
      fullText: "",
      error:
        err instanceof Error
          ? `Network error while contacting YouTube: ${err.message}`
          : "Network error while contacting YouTube.",
      errorCode: "NETWORK_ERROR",
    };
  }
}
