import type { LearningDocument } from "./types";

export interface AssistantReply {
  answer: string;
  mode: "llm" | "extractive_local";
  provider: string;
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

export async function generateGroundedAnswer(
  doc: LearningDocument,
  question: string,
  preferredProvider: "auto" | "openai" | "gemini" | "groq" | "local" = "auto"
): Promise<AssistantReply> {
  if (preferredProvider === "local") {
    return runLocalExtractiveAssistant(doc, question);
  }

  const systemPrompt = `You are Bhasha Sethu's Learning Assistant.
STRICT GROUNDING RULES:
1. Answer ONLY using the provided learning material below.
2. Do NOT invent facts, examples, or external references not supported by the material.
3. If the material does not contain enough information to answer, state that clearly.
4. Support multilingual requests (e.g., explaining in simple Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali, or Indian English) while staying faithful to the source content.
5. Keep formatting clean with Markdown headings and bullet points.`;

  const contextBlock = `Title: ${doc.title}
Language: ${doc.language}
Source Type: ${doc.sourceType}
Content:
${doc.fullText.slice(0, 24000)}`;

  const openaiKey = process.env.OPENAI_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  if ((preferredProvider === "gemini" || preferredProvider === "auto") && geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              {
                role: "user",
                parts: [{ text: `${contextBlock}\n\nUser Question: ${question}` }],
              },
            ],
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
          return { answer: text, mode: "llm", provider: "Gemini" };
        }
      }
    } catch {
      // Fall through to next provider
    }
  }

  if ((preferredProvider === "openai" || preferredProvider === "auto") && openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `${contextBlock}\n\nUser Question: ${question}` },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) {
          return { answer: text, mode: "llm", provider: "OpenAI" };
        }
      }
    } catch {
      // Fall through
    }
  }

  if ((preferredProvider === "groq" || preferredProvider === "auto") && groqKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `${contextBlock}\n\nUser Question: ${question}` },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) {
          return { answer: text, mode: "llm", provider: "Groq" };
        }
      }
    } catch {
      // Fall through
    }
  }

  return runLocalExtractiveAssistant(doc, question);
}
