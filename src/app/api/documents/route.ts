import { NextResponse } from "next/server";
import { listDocuments, saveDocument } from "@/lib/storage";
import type { LearningDocument } from "@/lib/types";

export async function GET() {
  try {
    const documents = await listDocuments();
    return NextResponse.json({ documents });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load documents.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<LearningDocument>;
    if (!body.title || typeof body.title !== "string") {
      return NextResponse.json(
        { error: "Document title is required." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const doc: LearningDocument = {
      id: body.id || `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: body.title.trim(),
      sourceType: body.sourceType || "voice",
      fileType: body.fileType || "VOICE",
      language: body.language || "auto",
      accent: body.accent,
      isCodeMixed: Boolean(body.isCodeMixed),
      durationSeconds: body.durationSeconds,
      pageCount: body.pageCount,
      processingTimeMs: body.processingTimeMs ?? 0,
      status: body.status || "completed",
      errorMessage: body.errorMessage,
      mediaUrl: body.mediaUrl,
      youtubeUrl: body.youtubeUrl,
      youtubeThumbnail: body.youtubeThumbnail,
      segments: Array.isArray(body.segments) ? body.segments : [],
      fullText: body.fullText || "",
      extractionMethod: body.extractionMethod || "web_speech_api",
      createdAt: body.createdAt || now,
      updatedAt: now,
    };

    const saved = await saveDocument(doc);
    return NextResponse.json({ document: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save document.",
      },
      { status: 500 }
    );
  }
}
