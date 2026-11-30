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

export async function probeExactMediaDuration(filePath: string): Promise<number | undefined> {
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
    return hrs * 3600 + mins * 60 + secs;
  }
}

export async function probeMediaDuration(filePath: string): Promise<number | undefined> {
  const exact = await probeExactMediaDuration(filePath);
  return typeof exact === "number" ? Math.round(exact) : undefined;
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

export interface AudioChunk {
  audioPath: string;
  offsetSeconds: number;
}

const MAX_DIRECT_WHISPER_BYTES = 20 * 1024 * 1024; // Keep comfortable headroom below 25 MB API limit
const CHUNK_DURATION_SECONDS = 1200; // 20 min @ 64 kbps ~= 9.6 MB per chunk

export async function splitAudioIntoChunks(
  audioPath: string
): Promise<{ chunks: AudioChunk[]; cleanup: () => Promise<void> }> {
  const stat = await fs.stat(audioPath);
  if (stat.size <= MAX_DIRECT_WHISPER_BYTES) {
    return {
      chunks: [{ audioPath, offsetSeconds: 0 }],
      cleanup: async () => {},
    };
  }

  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath) {
    return {
      chunks: [{ audioPath, offsetSeconds: 0 }],
      cleanup: async () => {},
    };
  }

  const chunkDir = await fs.mkdtemp(path.join(os.tmpdir(), "bhasha-sethu-chunks-"));
  const outPattern = path.join(chunkDir, "chunk-%03d.mp3");
  const isMp3 = path.extname(audioPath).toLowerCase() === ".mp3";
  const codecArgs = isMp3
    ? ["-c", "copy"]
    : ["-acodec", "libmp3lame", "-ar", "16000", "-ac", "1", "-b:a", "64k"];

  try {
    await execFileAsync(
      ffmpegPath,
      [
        "-y",
        "-i",
        audioPath,
        "-vn",
        "-f",
        "segment",
        "-segment_time",
        String(CHUNK_DURATION_SECONDS),
        ...codecArgs,
        outPattern,
      ],
      { timeout: 180000 }
    );

    const files = (await fs.readdir(chunkDir))
      .filter((f) => f.startsWith("chunk-") && f.endsWith(".mp3"))
      .sort();

    if (files.length === 0) {
      return {
        chunks: [{ audioPath, offsetSeconds: 0 }],
        cleanup: async () => {
          await fs.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
        },
      };
    }

    const chunks: AudioChunk[] = [];
    let offset = 0;
    for (const file of files) {
      const chunkPath = path.join(chunkDir, file);
      chunks.push({ audioPath: chunkPath, offsetSeconds: Number(offset.toFixed(2)) });
      const dur = await probeExactMediaDuration(chunkPath);
      offset += typeof dur === "number" && dur > 0 ? dur : CHUNK_DURATION_SECONDS;
    }

    return {
      chunks,
      cleanup: async () => {
        await fs.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
      },
    };
  } catch (err) {
    await fs.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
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
