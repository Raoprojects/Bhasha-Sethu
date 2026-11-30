import fs from "node:fs/promises";
import os from "node:os";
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

  if (!doc.mediaUrl) {
    return NextResponse.json(
      { error: "No media file is attached to this document for re-transcription." },
      { status: 400 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    language?: string;
    accent?: string;
    isCodeMixed?: boolean;
  };

  const startedAt = Date.now();
  const settings = await getSettings();

  let cleanupDownload = async () => {};
  let cleanupAudio = async () => {};
  try {
    let sourcePath: string;
    if (doc.mediaUrl.startsWith("/api/media/")) {
      const filename = doc.mediaUrl.replace("/api/media/", "");
      sourcePath = getLocalMediaPath(path.basename(filename));
    } else if (/^https?:\/\//i.test(doc.mediaUrl)) {
      const mediaRes = await fetch(doc.mediaUrl, { signal: AbortSignal.timeout(60000) });
      if (!mediaRes.ok) {
        return NextResponse.json(
          { error: `Failed to fetch stored media file (HTTP ${mediaRes.status}).` },
          { status: 422 }
        );
      }
      const ext = path.extname(doc.mediaUrl.split("?")[0]) || `.${doc.fileType.toLowerCase() || "mp3"}`;
      const tmpDownload = path.join(os.tmpdir(), `bhasha-sethu-retry-${Date.now()}${ext}`);
      await fs.writeFile(tmpDownload, Buffer.from(await mediaRes.arrayBuffer()));
      sourcePath = tmpDownload;
      cleanupDownload = async () => {
        await fs.rm(tmpDownload, { force: true }).catch(() => {});
      };
    } else {
      return NextResponse.json(
        { error: "Unsupported media URL for re-transcription." },
        { status: 400 }
      );
    }

    const extracted = await extractAudioForWhisper(sourcePath);
    cleanupAudio = extracted.cleanup;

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
    await cleanupAudio();
    await cleanupDownload();
  }
}
