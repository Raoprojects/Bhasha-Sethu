import path from "node:path";
import { NextResponse } from "next/server";
import { extractAudioForWhisper } from "@/lib/media";
import { getDocument, getLocalMediaPath, getSettings, saveDocument } from "@/lib/storage";
import { transcribeWithWhisper } from "@/lib/stt";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const doc = await getDocument(id);
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  if (!doc.mediaUrl || !doc.mediaUrl.startsWith("/api/media/")) {
    return NextResponse.json(
      { error: "No local media file is attached to this document for re-transcription." },
      { status: 400 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    language?: string;
    accent?: string;
    isCodeMixed?: boolean;
  };

  const startedAt = Date.now();
  const filename = doc.mediaUrl.replace("/api/media/", "");
  const localPath = getLocalMediaPath(path.basename(filename));
  const settings = await getSettings();

  let cleanup = async () => {};
  try {
    const extracted = await extractAudioForWhisper(localPath);
    cleanup = extracted.cleanup;

    const stt = await transcribeWithWhisper(extracted.audioPath, {
      language: body.language || doc.language,
      accent: body.accent || doc.accent,
      isCodeMixed: body.isCodeMixed ?? doc.isCodeMixed,
      preferredProvider: settings.sttProvider,
    });

    const elapsed = Date.now() - startedAt;

    if (!stt.ok) {
      const updated = await saveDocument({
        ...doc,
        status: stt.errorCode === "NO_STT_KEY" ? "needs_transcription" : "error",
        errorMessage: stt.errorMessage,
        processingTimeMs: elapsed,
        updatedAt: new Date().toISOString(),
      });
      return NextResponse.json({ document: updated, error: stt.errorMessage }, { status: 422 });
    }

    const updated = await saveDocument({
      ...doc,
      language: stt.language || doc.language,
      segments: stt.segments,
      fullText: stt.fullText,
      status: "completed",
      errorMessage: undefined,
      extractionMethod: "whisper_stt",
      processingTimeMs: elapsed,
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json({ document: updated });
  } finally {
    await cleanup();
  }
}
