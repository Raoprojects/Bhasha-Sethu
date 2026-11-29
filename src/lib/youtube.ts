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
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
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

    // Attempt to fetch public caption tracks from the public watch page
    const watchRes = await fetch(canonicalUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!watchRes.ok) {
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
        error: "Video metadata loaded, but public captions could not be accessed.",
        errorCode: "NO_CAPTIONS",
      };
    }

    const html = await watchRes.text();
    const captionMatch = html.match(/"captionTracks":(\[.*?\])/);
    if (!captionMatch) {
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

    const tracks = JSON.parse(captionMatch[1]) as Array<{
      baseUrl: string;
      languageCode: string;
      name?: { simpleText?: string };
      kind?: string;
    }>;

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
        error: "This video has empty caption tracks.",
        errorCode: "NO_CAPTIONS",
      };
    }

    const selectedTrack =
      (preferredLang !== "auto"
        ? tracks.find((t) => t.languageCode?.startsWith(preferredLang))
        : undefined) ||
      tracks.find((t) => t.kind !== "asr") ||
      tracks[0];

    const captionRes = await fetch(selectedTrack.baseUrl, {
      signal: AbortSignal.timeout(10000),
    });
    const xml = await captionRes.text();

    const segments: TranscriptSegment[] = [];
    const regex = /<text start="([\d.]+)" dur="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g;
    let m: RegExpExecArray | null;
    let idx = 1;
    while ((m = regex.exec(xml)) !== null) {
      const start = Number(m[1]);
      const dur = Number(m[2]);
      const rawText = decodeHtmlEntities(m[3].replace(/<[^>]+>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
      if (rawText) {
        segments.push({
          id: `yt-${idx++}`,
          start,
          end: Number((start + dur).toFixed(2)),
          text: rawText,
          confidence: selectedTrack.kind === "asr" ? 0.82 : 0.96,
        });
      }
    }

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
