import fs from "node:fs/promises";
import path from "node:path";
import type { TranscriptSegment, WordConfidence } from "./types";

export interface WhisperTranscriptionResult {
  ok: boolean;
  language?: string;
  segments: TranscriptSegment[];
  fullText: string;
  errorCode?: "NO_STT_KEY" | "API_ERROR" | "UNRECOGNIZED_AUDIO";
  errorMessage?: string;
}

function logprobToConfidence(avgLogprob?: number): number {
  if (typeof avgLogprob !== "number" || !Number.isFinite(avgLogprob)) return 0.9;
  const prob = Math.exp(avgLogprob);
  return Math.max(0.1, Math.min(0.99, Number(prob.toFixed(2))));
}

export async function transcribeWithWhisper(
  audioPath: string,
  options: {
    language?: string;
    accent?: string;
    isCodeMixed?: boolean;
    preferredProvider?: "auto" | "openai" | "groq" | "custom";
  }
): Promise<WhisperTranscriptionResult> {
  const openaiKey = process.env.OPENAI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const customUrl = process.env.WHISPER_API_URL;

  let endpoint = "";
  let apiKey = "";
  let model = "whisper-1";

  const pref = options.preferredProvider || "auto";
  if ((pref === "custom" || pref === "auto") && customUrl) {
    endpoint = customUrl;
    apiKey = process.env.WHISPER_API_KEY || "";
    model = process.env.WHISPER_MODEL || "whisper-1";
  } else if ((pref === "groq" || pref === "auto") && groqKey) {
    endpoint = "https://api.groq.com/openai/v1/audio/transcriptions";
    apiKey = groqKey;
    model = "whisper-large-v3-turbo";
  } else if ((pref === "openai" || pref === "auto") && openaiKey) {
    endpoint = "https://api.openai.com/v1/audio/transcriptions";
    apiKey = openaiKey;
    model = "whisper-1";
  }

  if (!endpoint) {
    return {
      ok: false,
      segments: [],
      fullText: "",
      errorCode: "NO_STT_KEY",
      errorMessage:
        "No Speech-to-Text API key is configured. Add OPENAI_API_KEY, GROQ_API_KEY, or WHISPER_API_URL in .env.local to enable automatic Whisper transcription. Your media file has been saved and can be played or transcribed manually in the Editor.",
    };
  }

  try {
    const fileBuffer = await fs.readFile(audioPath);
    const ext = path.extname(audioPath).toLowerCase() || ".mp3";
    const mime =
      ext === ".wav"
        ? "audio/wav"
        : ext === ".m4a"
        ? "audio/mp4"
        : "audio/mpeg";

    const formData = new FormData();
    formData.append(
      "file",
      new Blob([fileBuffer], { type: mime }),
      `audio${ext}`
    );
    formData.append("model", model);
    formData.append("response_format", "verbose_json");
    formData.append("timestamp_granularities[]", "segment");
    formData.append("timestamp_granularities[]", "word");

    if (options.language && options.language !== "auto") {
      formData.append("language", options.language);
    }

    const promptHints: string[] = [];
    if (options.accent) {
      promptHints.push(`Regional accent: ${options.accent}`);
    }
    if (options.isCodeMixed) {
      promptHints.push("Preserve code-mixed speech such as Kanglish or Hinglish naturally.");
    }
    if (promptHints.length > 0) {
      formData.append("prompt", promptHints.join(" "));
    }

    const headers: Record<string, string> = {};
    if (apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`;
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: formData,
      signal: AbortSignal.timeout(120000),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        ok: false,
        segments: [],
        fullText: "",
        errorCode: "API_ERROR",
        errorMessage: `Whisper API error (${res.status}): ${errText.slice(0, 220)}`,
      };
    }

    const data = (await res.json()) as {
      text?: string;
      language?: string;
      segments?: Array<{
        id?: number;
        start: number;
        end: number;
        text: string;
        avg_logprob?: number;
        no_speech_prob?: number;
      }>;
      words?: Array<{
        word: string;
        start: number;
        end: number;
        probability?: number;
      }>;
    };

    const wordsList: WordConfidence[] = (data.words || []).map((w) => ({
      word: w.word,
      start: w.start,
      end: w.end,
      confidence: typeof w.probability === "number" ? w.probability : 0.9,
    }));

    const segments: TranscriptSegment[] = (data.segments || []).map((seg, i) => {
      const segConfidence = logprobToConfidence(seg.avg_logprob);
      const segWords = wordsList.filter(
        (w) =>
          typeof w.start === "number" &&
          w.start >= seg.start - 0.1 &&
          w.start <= seg.end + 0.1
      );
      const lowConfidenceWords = segWords
        .filter((w) => w.confidence < 0.72)
        .map((w) => w.word.trim())
        .filter(Boolean);

      return {
        id: `seg-${i + 1}`,
        start: Number(seg.start.toFixed(2)),
        end: Number(seg.end.toFixed(2)),
        text: seg.text.trim(),
        confidence: segConfidence,
        lowConfidenceWords:
          lowConfidenceWords.length > 0 ? lowConfidenceWords : undefined,
      };
    });

    const fullText = (data.text || segments.map((s) => s.text).join(" ")).trim();
    if (!fullText) {
      return {
        ok: false,
        segments: [],
        fullText: "",
        errorCode: "UNRECOGNIZED_AUDIO",
        errorMessage:
          "Speech could not be recognized in this audio. Check for excessive background noise or try selecting the spoken language manually.",
      };
    }

    return {
      ok: true,
      language: data.language || options.language || "auto",
      segments:
        segments.length > 0
          ? segments
          : [{ id: "seg-1", start: 0, end: 0, text: fullText, confidence: 0.9 }],
      fullText,
    };
  } catch (err) {
    return {
      ok: false,
      segments: [],
      fullText: "",
      errorCode: "API_ERROR",
      errorMessage:
        err instanceof Error
          ? `Transcription failed: ${err.message}`
          : "Transcription failed due to a network or server error.",
    };
  }
}
