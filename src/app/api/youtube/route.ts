import { NextResponse } from "next/server";
import { saveDocument } from "@/lib/storage";
import type { LearningDocument } from "@/lib/types";
import { fetchYouTubeInfo } from "@/lib/youtube";

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const body = (await req.json()) as {
      url?: string;
      language?: string;
      save?: boolean;
    };

    if (!body.url || typeof body.url !== "string") {
      return NextResponse.json(
        { error: "Please provide a YouTube video link." },
        { status: 400 }
      );
    }

    const info = await fetchYouTubeInfo(body.url, body.language || "auto");

    if (!body.save) {
      return NextResponse.json({ preview: info });
    }

    if (!info.valid || !info.videoId) {
      return NextResponse.json(
        { error: info.error || "Invalid YouTube URL." },
        { status: 400 }
      );
    }

    if (!info.captionsAvailable || info.segments.length === 0) {
      return NextResponse.json(
        {
          error:
            info.error ||
            "Public captions are not available for this video. Bhasha Sethu only processes accessible, authorized caption tracks.",
          preview: info,
        },
        { status: 422 }
      );
    }

    const lastSeg = info.segments[info.segments.length - 1];
    const now = new Date().toISOString();
    const doc: LearningDocument = {
      id: `yt-${info.videoId}-${Date.now().toString(36)}`,
      title: info.title || `YouTube Video (${info.videoId})`,
      sourceType: "youtube",
      fileType: "YOUTUBE",
      language: info.captionLanguage || body.language || "auto",
      durationSeconds: lastSeg ? Math.ceil(lastSeg.end) : undefined,
      processingTimeMs: Date.now() - startedAt,
      status: "completed",
      youtubeUrl: info.canonicalUrl,
      youtubeThumbnail: info.thumbnailUrl,
      segments: info.segments,
      fullText: info.fullText,
      extractionMethod: "youtube_captions",
      createdAt: now,
      updatedAt: now,
    };

    const saved = await saveDocument(doc);
    return NextResponse.json({ document: saved, preview: info }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to process YouTube link: ${err.message}`
            : "Failed to process YouTube link.",
      },
      { status: 500 }
    );
  }
}
