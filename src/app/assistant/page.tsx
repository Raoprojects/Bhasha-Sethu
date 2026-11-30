"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  Send,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Loader2,
  BookOpen,
} from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui/primitives";
import { getLanguageMeta } from "@/lib/languages";
import type { LearningDocument } from "@/lib/types";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "llm" | "extractive_local";
  provider?: string;
  warning?: string;
}

const QUICK_PROMPTS = [
  "Explain this lesson in simple Kannada",
  "Summarize this lecture",
  "Extract important points",
  "Explain difficult technical terms",
  "Generate MCQs",
  "Prepare revision notes",
];

function AssistantInner() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("id") || "";

  const [documents, setDocuments] = useState<LearningDocument[]>([]);
  const [selectedId, setSelectedId] = useState(initialId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [docsLoading, setDocsLoading] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsPitch, setTtsPitch] = useState(1);
  const msgCounterRef = useRef(0);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (typeof data?.settings?.ttsRate === "number") {
          setTtsRate(data.settings.ttsRate);
        }
        if (typeof data?.settings?.ttsPitch === "number") {
          setTtsPitch(data.settings.ttsPitch);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/documents")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.documents)) {
          setDocuments(data.documents);
          if (!selectedId && data.documents.length > 0) {
            setSelectedId(data.documents[0].id);
          }
        }
      })
      .catch(() => {})
      .finally(() => setDocsLoading(false));
  }, [selectedId]);

  const selectedDoc = documents.find((d) => d.id === selectedId);

  const askQuestion = async (promptText: string) => {
    if (!selectedId || !promptText.trim() || loading) return;
    msgCounterRef.current += 1;
    const userMsg: ChatMessage = {
      id: `u-${msgCounterRef.current}`,
      role: "user",
      content: promptText.trim(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setLoading(true);

    try {
      const historyPayload = messages
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: selectedId,
          question: promptText.trim(),
          history: historyPayload,
        }),
      });
      const data = await res.json();
      msgCounterRef.current += 1;
      const assistantMsg: ChatMessage = {
        id: `a-${msgCounterRef.current}`,
        role: "assistant",
        content: data.answer || data.error || "Unable to generate a response.",
        mode: data.mode,
        provider: data.provider,
        warning: data.warning,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      msgCounterRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${msgCounterRef.current}`,
          role: "assistant",
          content: "Network error while contacting the Learning Assistant.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const toggleSpeak = (msg: ChatMessage) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      msg.content.replace(/[#*_>`]/g, "")
    );
    utterance.lang = getLanguageMeta(selectedDoc?.language).speechLocale || "en-IN";
    utterance.rate = ttsRate;
    utterance.pitch = ttsPitch;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleVoiceQuestion = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = getLanguageMeta(selectedDoc?.language).speechLocale || "en-IN";
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript;
      if (spoken) {
        setQuestion(spoken);
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Learning Assistant
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Ask questions, generate revision notes, or request explanations grounded strictly in your saved material.
        </p>
      </div>

      {/* Source Selector */}
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <BookOpen className="h-4 w-4 text-blue-600 shrink-0" />
          <Select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setMessages([]);
            }}
            disabled={docsLoading || documents.length === 0}
            aria-label="Select learning material"
          >
            {documents.length === 0 ? (
              <option value="">No saved documents available</option>
            ) : (
              documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.fileType})
                </option>
              ))
            )}
          </Select>
        </div>
        {selectedDoc && (
          <Badge variant="blue">
            {getLanguageMeta(selectedDoc.language).name}
          </Badge>
        )}
      </Card>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={!selectedId || loading}
            onClick={() => askQuestion(prompt)}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Area */}
      <Card className="p-4 sm:p-5 flex flex-col min-h-[420px]">
        <div className="flex-1 space-y-4 overflow-y-auto max-h-[460px] pr-1">
          {messages.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center px-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Sparkles className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-800">
                Grounded Study Companion
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-md">
                Select one of your saved transcripts or PDFs above and click a quick prompt or ask your own question. Answers are grounded only in your material.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === "user"
                    ? "flex justify-end"
                    : "flex justify-start"
                }
              >
                <div
                  className={
                    msg.role === "user"
                      ? "max-w-[85%] rounded-xl bg-blue-600 px-4 py-2.5 text-sm text-white"
                      : "max-w-[90%] rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 space-y-2"
                  }
                >
                  <div className="whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </div>
                  {msg.role === "assistant" && (
                    <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-200/70">
                      <span className="text-[11px] text-slate-500">
                        {msg.provider || "Assistant"}
                        {msg.warning ? ` · ${msg.warning}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSpeak(msg)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                      >
                        {speakingId === msg.id ? (
                          <>
                            <VolumeX className="h-3.5 w-3.5" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" />
                            Listen
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analyzing your material...
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(question);
          }}
          className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2"
        >
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={handleVoiceQuestion}
            disabled={!selectedId || loading}
            aria-label="Ask with voice"
            title="Ask with voice"
          >
            {listening ? (
              <MicOff className="h-4 w-4 text-red-600" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </Button>
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about the selected learning material..."
            disabled={!selectedId || loading}
          />
          <Button type="submit" disabled={!selectedId || !question.trim() || loading}>
            <Send className="h-4 w-4" />
            Ask
          </Button>
        </form>
      </Card>
    </div>
  );
}

export default function AssistantPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Learning Assistant...
        </div>
      }
    >
      <AssistantInner />
    </Suspense>
  );
}
