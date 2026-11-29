import path from "node:path";
import { NextResponse } from "next/server";
import {
  extractAudioForWhisper,
  extractTextFromPdfBuffer,
  probeMediaDuration,
  textToSegments,
} from "@/lib/media";
import { getSettings, saveDocument, saveMediaFile } from "@/lib/storage";
import { transcribeWithWhisper } from "@/lib/stt";
import type { LearningDocument, SourceType } from "@/lib/types";

const ALLOWED_EXTENSIONS = new Set([
  ".mp3",
  ".wav",
  ".m4a",
  ".mp4",
  ".mov",
  ".pdf",
  ".txt",
]);

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const language = String(formData.get("language") || "auto");
    const accent = formData.get("accent") ? String(formData.get("accent")) : undefined;
    const isCodeMixed = formData.get("isCodeMixed") === "true";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a valid file." },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        {
          error: `Unsupported file format "${ext || "unknown"}". Accepted formats: MP3, WAV, M4A, MP4, MOV, PDF, TXT.`,
        },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "The uploaded file is empty." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        {
          error: `File exceeds the 100 MB upload limit (${(file.size / (1024 * 1024)).toFixed(1)} MB). Please compress or trim the file and retry.`,
        },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const baseTitle = file.name.replace(/\.[^/.]+$/, "");
    const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();

    // Document text extraction path (PDF & TXT) — explicitly NOT speech transcription
    if (ext === ".txt" || ext === ".pdf") {
      let extractedText = "";
      let pageCount: number | undefined;

      if (ext === ".txt") {
        extractedText = buffer.toString("utf-8").trim();
      } else {
        const pdfResult = await extractTextFromPdfBuffer(buffer);
        extractedText = pdfResult.text;
        pageCount = pdfResult.pageCount;
      }

      if (!extractedText) {
        return NextResponse.json(
          {
            error:
              ext === ".pdf"
                ? "No selectable text could be extracted from this PDF (it may be a scanned image-only PDF)."
                : "The text file contains no readable content.",
          },
          { status: 422 }
        );
      }

      const segments = textToSegments(extractedText);
      const doc: LearningDocument = {
        id,
        title: baseTitle,
        sourceType: ext === ".pdf" ? "pdf" : "txt",
        fileType: ext.slice(1).toUpperCase(),
        language,
        accent,
        isCodeMixed,
        pageCount,
        processingTimeMs: Date.now() - startedAt,
        status: "completed",
        segments,
        fullText: extractedText,
        extractionMethod: "document_text_extraction",
        createdAt: now,
        updatedAt: now,
      };

      const saved = await saveDocument(doc);
      return NextResponse.json({ document: saved }, { status: 201 });
    }

    // Audio / Video media path (MP3, WAV, M4A, MP4, MOV)
    const isVideo = ext === ".mp4" || ext === ".mov";
    const sourceType: SourceType = isVideo ? "video" : "audio";
    const contentType =
      file.type ||
      (ext === ".mp3"
        ? "audio/mpeg"
        : ext === ".wav"
        ? "audio/wav"
        : ext === ".m4a"
        ? "audio/mp4"
        : ext === ".mp4"
        ? "video/mp4"
        : "video/quicktime");

    const { mediaUrl, localPath } = await saveMediaFile(file.name, buffer, contentType);
    const durationSeconds = await probeMediaDuration(localPath);
    const settings = await getSettings();

    let cleanup = async () => {};
    let sttResult;
    try {
      const extracted = await extractAudioForWhisper(localPath);
      cleanup = extracted.cleanup;
      sttResult = await transcribeWithWhisper(extracted.audioPath, {
        language,
        accent,
        isCodeMixed,
        preferredProvider: settings.sttProvider,
      });
    } finally {
      await cleanup();
    }

    const doc: LearningDocument = {
      id,
      title: baseTitle,
      sourceType,
      fileType: ext.slice(1).toUpperCase(),
      language: sttResult.ok && sttResult.language ? sttResult.language : language,
      accent,
      isCodeMixed,
      durationSeconds,
      processingTimeMs: Date.now() - startedAt,
      status: sttResult.ok
        ? "completed"
        : sttResult.errorCode === "NO_STT_KEY"
        ? "needs_transcription"
        : "error",
      errorMessage: sttResult.ok ? undefined : sttResult.errorMessage,
      mediaUrl,
      segments: sttResult.segments,
      fullText: sttResult.fullText,
      extractionMethod: "whisper_stt",
      createdAt: now,
      updatedAt: now,
    };

    const saved = await saveDocument(doc);
    return NextResponse.json({ document: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Upload processing failed: ${err.message}`
            : "Upload processing failed.",
      },
      { status: 500 }
    );
  }
}
