import { getLanguageMeta } from "./languages";
import type { TranscriptSegment } from "./types";

export interface TranslationResult {
  ok: boolean;
  segments?: TranscriptSegment[];
  fullText?: string;
  provider?: string;
  error?: string;
}

export async function translateSegments(
  segments: TranscriptSegment[],
  targetLanguageCode: string
): Promise<TranslationResult> {
  const targetMeta = getLanguageMeta(targetLanguageCode);
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  if (!geminiKey && !openaiKey && !groqKey) {
    return {
      ok: false,
      error:
        "No translation/LLM API key is configured. Add GEMINI_API_KEY, OPENAI_API_KEY, or GROQ_API_KEY in .env.local (or Vercel Environment Variables) to translate transcripts.",
    };
  }

  const payload = segments.map((s) => ({ id: s.id, text: s.text }));
  const prompt = `Translate each item's "text" field into ${targetMeta.name} (${targetMeta.nativeName}) naturally and accurately for an educational learner.
Preserve technical terms where appropriate, keep the exact same "id" values, and return ONLY a valid JSON array of objects: [{"id": "...", "text": "..."}].

Input JSON:
${JSON.stringify(payload)}`;

  let rawResponse = "";
  let provider = "";

  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
          }),
          signal: AbortSignal.timeout(45000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        rawResponse = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
        provider = "Gemini";
      }
    } catch {
      // fall through
    }
  }

  if (!rawResponse && openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(45000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        rawResponse = json.choices?.[0]?.message?.content || "";
        provider = "OpenAI";
      }
    } catch {
      // fall through
    }
  }

  if (!rawResponse && groqKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(45000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        rawResponse = json.choices?.[0]?.message?.content || "";
        provider = "Groq";
      }
    } catch {
      // fall through
    }
  }

  if (!rawResponse) {
    return {
      ok: false,
      error: "Translation API request failed. Please check your API key quota and retry.",
    };
  }

  try {
    const cleaned = rawResponse
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Array<{ id: string; text: string }>;
    const map = new Map(parsed.map((item) => [item.id, item.text]));
    const updatedSegments = segments.map((s) => ({
      ...s,
      text: map.get(s.id) ?? s.text,
    }));
    return {
      ok: true,
      segments: updatedSegments,
      fullText: updatedSegments.map((s) => s.text).join("\n"),
      provider,
    };
  } catch {
    return {
      ok: false,
      error: "Could not parse translated segments from the AI provider.",
    };
  }
}
