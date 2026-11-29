import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import ffmpegStatic from "ffmpeg-static";
import type { TranscriptSegment } from "./types";

const execFileAsync = promisify(execFile);

export function getFfmpegPath(): string | null {
  if (typeof ffmpegStatic === "string" && ffmpegStatic.length > 0) {
    return ffmpegStatic;
  }
  return null;
}

export async function probeMediaDuration(filePath: string): Promise<number | undefined> {
  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath) return undefined;

  try {
    // ffmpeg prints stream info and "Duration: HH:MM:SS.xx" to stderr and exits with code 1 when no output is specified
    await execFileAsync(ffmpegPath, ["-i", filePath], { timeout: 15000 });
    return undefined;
  } catch (err: unknown) {
    const stderr =
      err && typeof err === "object" && "stderr" in err
        ? String((err as { stderr: unknown }).stderr)
        : "";
    const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (!match) return undefined;
    const hrs = Number(match[1]);
    const mins = Number(match[2]);
    const secs = Number(match[3]);
    return Math.round(hrs * 3600 + mins * 60 + secs);
  }
}

export async function extractAudioForWhisper(
  inputPath: string
): Promise<{ audioPath: string; cleanup: () => Promise<void> }> {
  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath) {
    return { audioPath: inputPath, cleanup: async () => {} };
  }

  const outPath = path.join(
    os.tmpdir(),
    `bhasha-sethu-${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`
  );

  await execFileAsync(
    ffmpegPath,
    [
      "-y",
      "-i",
      inputPath,
      "-vn",
      "-acodec",
      "libmp3lame",
      "-ar",
      "16000",
      "-ac",
      "1",
      "-b:a",
      "64k",
      outPath,
    ],
    { timeout: 120000 }
  );

  return {
    audioPath: outPath,
    cleanup: async () => {
      await fs.rm(outPath, { force: true }).catch(() => {});
    },
  };
}

export async function extractTextFromPdfBuffer(
  buffer: Buffer
): Promise<{ text: string; pageCount: number }> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const uint8 = new Uint8Array(buffer);
  const pdf = await getDocumentProxy(uint8);
  const pageCount = pdf.numPages;
  const { text } = await extractText(pdf, { mergePages: true });
  return {
    text: (text || "").trim(),
    pageCount,
  };
}

export function textToSegments(text: string): TranscriptSegment[] {
  const paragraphs = text
    .split(/\n{2,}|\r\n\r\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0 && text.trim()) {
    return [
      {
        id: "seg-1",
        start: 0,
        end: 0,
        text: text.trim(),
        confidence: 1,
      },
    ];
  }

  return paragraphs.map((p, idx) => ({
    id: `seg-${idx + 1}`,
    start: 0,
    end: 0,
    text: p,
    confidence: 1,
  }));
}
