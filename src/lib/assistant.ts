import { getConfiguredEnv } from "./env";
import type { LearningDocument } from "./types";

export interface AssistantTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantReply {
  answer: string;
  mode: "llm" | "extractive_local";
  provider: string;
  warning?: string;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite-preview";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
const MAX_CONTEXT_CHARS = 24000;

function selectRelevantDocumentContext(
  fullText: string,
  question: string,
  maxChars = MAX_CONTEXT_CHARS
): string {
  if (fullText.length <= maxChars) return fullText;

  const introBudget = 6000;
  const intro = fullText.slice(0, introBudget);
  const remainder = fullText.slice(introBudget);

  // Split remainder into ~1500-char chunks to score against query keywords
  const chunkSize = 1500;
  const chunks: Array<{ index: number; text: string; score: number }> = [];
  const qWords = question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  for (let i = 0; i < remainder.length; i += chunkSize) {
    const slice = remainder.slice(i, i + chunkSize);
    const lower = slice.toLowerCase();
    const score = qWords.reduce((acc, w) => acc + (lower.includes(w) ? 1 : 0), 0);
    chunks.push({ index: i, text: slice, score });
  }

  const remainingBudget = maxChars - introBudget - 120;
  const maxChunks = Math.max(1, Math.floor(remainingBudget / chunkSize));
  const hasMatches = chunks.some((c) => c.score > 0);

  const selected = hasMatches
    ? [...chunks]
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .slice(0, maxChunks)
        .sort((a, b) => a.index - b.index)
    : chunks.filter(
        (_, idx) => idx % Math.max(1, Math.floor(chunks.length / maxChunks)) === 0
      ).slice(0, maxChunks);

  const body = selected.map((c) => c.text).join("\n...\n");
  return `${intro}\n...\n${body}`.slice(0, maxChars);
}

function runLocalExtractiveAssistant(
  doc: LearningDocument,
  question: string
): AssistantReply {
  const text = doc.fullText.trim();
  if (!text) {
    return {
      answer:
        "This document does not have any extracted text or transcript yet. Please transcribe or add text in the Editor first.",
      mode: "extractive_local",
      provider: "Local Extractive Engine",
    };
  }

  const sentences = text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  const qLower = question.toLowerCase();

  if (qLower.includes("mcq") || qLower.includes("quiz") || qLower.includes("question")) {
    const picked = sentences.slice(0, 4);
    const mcqs = picked
      .map((s, idx) => {
        const words = s
          .replace(/[^\p{L}\p{N}\s]/gu, "")
          .split(/\s+/)
          .filter((w) => w.length > 4);
        const target = words[Math.floor(words.length / 2)] || words[0] || "concept";
        const blanked = s.replace(target, "________");
        return `**Q${idx + 1}.** Fill in the blank from "${doc.title}":\n> ${blanked}\n- **Answer:** ${target}`;
      })
      .join("\n\n");

    return {
      answer: `${mcqs || "Not enough full sentences in the document to generate MCQs."}\n\n_Generated directly from your saved material using Local Extractive Mode._`,
      mode: "extractive_local",
      provider: "Local Extractive Engine",
    };
  }

  if (qLower.includes("summar")) {
    const top = sentences.slice(0, 5).map((s) => `- ${s}`).join("\n");
    return {
      answer: `### Summary of "${doc.title}"\n\n${top || text.slice(0, 600)}\n\n_Note: Configure OPENAI_API_KEY, GEMINI_API_KEY, or GROQ_API_KEY in .env.local for abstractive & multilingual summaries._`,
      mode: "extractive_local",
      provider: "Local Extractive Engine",
    };
  }

  if (qLower.includes("point") || qLower.includes("revision") || qLower.includes("note")) {
    const points = sentences
      .slice(0, 8)
      .map((s, i) => `${i + 1}. ${s}`)
      .join("\n");
    return {
      answer: `### Key Points & Revision Notes\n\n${points || text.slice(0, 700)}`,
      mode: "extractive_local",
      provider: "Local Extractive Engine",
    };
  }

  if (qLower.includes("term") || qLower.includes("vocab") || qLower.includes("difficult")) {
    const tokens = text
      .replace(/[^\p{L}\p{N}\s-]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 7);
    const freq = new Map<string, number>();
    for (const t of tokens) {
      const k = t.toLowerCase();
      freq.set(k, (freq.get(k) || 0) + 1);
    }
    const topTerms = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([term, count]) => {
        const ctx = sentences.find((s) => s.toLowerCase().includes(term));
        return `- **${term}** (${count}x): ${ctx ? `"${ctx}"` : "Present in source text."}`;
      });
    return {
      answer: `### Key Terms Found in "${doc.title}"\n\n${topTerms.join("\n") || "No long technical terms detected."}`,
      mode: "extractive_local",
      provider: "Local Extractive Engine",
    };
  }

  // Keyword relevance search grounded in sentences
  const qWords = qLower
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const scored = sentences
    .map((s) => {
      const sLower = s.toLowerCase();
      const score = qWords.reduce((acc, w) => acc + (sLower.includes(w) ? 1 : 0), 0);
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  if (scored.length > 0) {
    return {
      answer: `### Relevant Excerpts from "${doc.title}"\n\n${scored
        .map((x) => `- ${x.s}`)
        .join("\n")}\n\n_Grounded strictly in your document. Add an LLM API key in .env.local for full conversational & Kannada/regional-language explanations._`,
      mode: "extractive_local",
      provider: "Local Extractive Engine",
    };
  }

  return {
    answer: `Based on **"${doc.title}"**, here are the opening excerpts:\n\n${sentences
      .slice(0, 3)
      .map((s) => `- ${s}`)
      .join("\n")}\n\n_No exact keyword match was found for your query, and no external LLM key is configured. Add OPENAI_API_KEY, GEMINI_API_KEY, or GROQ_API_KEY in .env.local for full multilingual Q&A._`,
    mode: "extractive_local",
    provider: "Local Extractive Engine",
  };
}

async function callOpenAICompatibleChat(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: AssistantTurn[];
  userPrompt: string;
}): Promise<{ text?: string; error?: string }> {
  try {
    const res = await fetch(params.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        messages: [
          { role: "system", content: params.systemPrompt },
          ...params.history.map((m) => ({ role: m.role, content: m.content })),
          { role: "user", content: params.userPrompt },
        ],
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return { error: `HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 140)}` : ""}` };
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    return text ? { text } : { error: "Empty response from provider." };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Network error contacting provider.",
    };
  }
}

export async function generateGroundedAnswer(
  doc: LearningDocument,
  question: string,
  preferredProvider: "auto" | "openai" | "gemini" | "groq" | "local" = "auto",
  history: AssistantTurn[] = []
): Promise<AssistantReply> {
  if (preferredProvider === "local") {
    return runLocalExtractiveAssistant(doc, question);
  }

  const trimmedHistory = history
    .filter((h) => h && (h.role === "user" || h.role === "assistant") && h.content?.trim())
    .slice(-6);

  const selectedContext = selectRelevantDocumentContext(doc.fullText, question);
  const systemPrompt = `You are Bhasha Sethu's Learning Assistant.
STRICT GROUNDING RULES:
1. Answer ONLY using the provided learning material below.
2. Do NOT invent facts, examples, or external references not supported by the material.
3. If the material does not contain enough information to answer, state that clearly.
4. Support multilingual requests (e.g., explaining in simple Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali, or Indian English) while staying faithful to the source content.
5. Keep formatting clean with Markdown headings and bullet points.

LEARNING MATERIAL:
Title: ${doc.title}
Language: ${doc.language}
Source Type: ${doc.sourceType}
Content:
${selectedContext}`;

  const userPrompt = question;
  const openaiKey = getConfiguredEnv("OPENAI_API_KEY");
  const geminiKey = getConfiguredEnv("GEMINI_API_KEY");
  const groqKey = getConfiguredEnv("GROQ_API_KEY");
  const providerErrors: string[] = [];

  if ((preferredProvider === "gemini" || preferredProvider === "auto") && geminiKey) {
    const geminiModel = getConfiguredEnv("GEMINI_MODEL") || DEFAULT_GEMINI_MODEL;
    try {
      const geminiContents = [
        ...trimmedHistory.map((h) => ({
          role: h.role === "assistant" ? "model" : "user",
          parts: [{ text: h.content }],
        })),
        {
          role: "user",
          parts: [{ text: userPrompt }],
        },
      ];

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: geminiContents,
          }),
          signal: AbortSignal.timeout(30000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return { answer: text, mode: "llm", provider: `Gemini (${geminiModel})` };
        }
        providerErrors.push(`Gemini (${geminiModel}): empty response`);
      } else {
        const errBody = await res.text().catch(() => "");
        providerErrors.push(
          `Gemini (${geminiModel}): HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 140)}` : ""}`
        );
      }
    } catch (err) {
      providerErrors.push(
        `Gemini (${geminiModel}): ${err instanceof Error ? err.message : "request failed"}`
      );
    }
  }

  if ((preferredProvider === "openai" || preferredProvider === "auto") && openaiKey) {
    const openaiModel = getConfiguredEnv("OPENAI_MODEL") || DEFAULT_OPENAI_MODEL;
    const result = await callOpenAICompatibleChat({
      endpoint: "https://api.openai.com/v1/chat/completions",
      apiKey: openaiKey,
      model: openaiModel,
      systemPrompt,
      history: trimmedHistory,
      userPrompt,
    });
    if (result.text) {
      return { answer: result.text, mode: "llm", provider: `OpenAI (${openaiModel})` };
    }
    if (result.error) providerErrors.push(`OpenAI: ${result.error}`);
  }

  if ((preferredProvider === "groq" || preferredProvider === "auto") && groqKey) {
    const groqModel = getConfiguredEnv("GROQ_MODEL") || DEFAULT_GROQ_MODEL;
    const result = await callOpenAICompatibleChat({
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: groqModel,
      systemPrompt,
      history: trimmedHistory,
      userPrompt,
    });
    if (result.text) {
      return { answer: result.text, mode: "llm", provider: `Groq (${groqModel})` };
    }
    if (result.error) providerErrors.push(`Groq: ${result.error}`);
  }

  const fallback = runLocalExtractiveAssistant(doc, question);
  if (providerErrors.length > 0) {
    return {
      ...fallback,
      warning: `Fell back to Local Extractive Mode (${providerErrors.join("; ")})`,
    };
  }
  return fallback;
}
