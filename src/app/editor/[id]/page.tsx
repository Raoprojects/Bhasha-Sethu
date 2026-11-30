"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Search,
  Copy,
  Check,
  Save,
  Download,
  Sparkles,
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
  FileText,
  PlaySquare,
  Loader2,
  Languages,
} from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { triggerTranscriptDownload, type ExportFormat } from "@/lib/export";
import { getLanguageMeta, SUPPORTED_LANGUAGES } from "@/lib/languages";
import type { LearningDocument, TranscriptSegment } from "@/lib/types";
import { cn, formatTimestamp } from "@/lib/utils";

export default function EditorPage() {
  const params = useParams<{ id: string }>();
  const docId = params?.id;

  const [doc, setDoc] = useState<LearningDocument | null>(null);
  const [title, setTitle] = useState("");
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Playback state
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  // Editor state
  const [searchQuery, setSearchQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("txt");
  const [targetLang, setTargetLang] = useState("kn");
  const [translating, setTranslating] = useState(false);

  useEffect(() => {
    if (!docId) return;
    let active = true;
    fetch(`/api/documents/${docId}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.document) {
          setDoc(data.document);
          setTitle(data.document.title);
          setSegments(
            data.document.segments?.length
              ? data.document.segments
              : [
                  {
                    id: "seg-1",
                    start: 0,
                    end: 0,
                    text: data.document.fullText || "",
                    confidence: 1,
                  },
                ]
          );
          if (data.document.durationSeconds) {
            setDuration(data.document.durationSeconds);
          }
        } else {
          setError(data.error || "Document not found.");
        }
      })
      .catch(() => {
        if (active) setError("Failed to load document.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [docId]);

  const togglePlay = () => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const seekTo = (time: number) => {
    const el = mediaRef.current;
    const clamped = Math.max(0, Math.min(time, duration || time));
    setCurrentTime(clamped);
    if (el) {
      el.currentTime = clamped;
    }
  };

  const changeRate = (rate: number) => {
    setPlaybackRate(rate);
    if (mediaRef.current) {
      mediaRef.current.playbackRate = rate;
    }
  };

  const handleSegmentChange = (id: string, nextText: string) => {
    setSegments((prev) =>
      prev.map((s) => (s.id === id ? { ...s, text: nextText } : s))
    );
  };

  const handleSave = async () => {
    if (!doc) return;
    setSaving(true);
    setSaveNotice(null);
    try {
      const fullText = segments.map((s) => s.text.trim()).filter(Boolean).join("\n");
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, segments, fullText }),
      });
      const data = await res.json();
      if (res.ok && data.document) {
        setDoc(data.document);
        setSaveNotice("Changes saved.");
        setTimeout(() => setSaveNotice(null), 2500);
      } else {
        setError(data.error || "Failed to save changes.");
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  };

  const handleRetryTranscription = async () => {
    if (!doc) return;
    setRetrying(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: doc.language }),
      });
      const data = await res.json();
      if (data.document) {
        setDoc(data.document);
        if (data.document.segments?.length) {
          setSegments(data.document.segments);
        }
      }
      if (!res.ok && data.error) {
        setError(data.error);
      }
    } catch {
      setError("Network error while retrying transcription.");
    } finally {
      setRetrying(false);
    }
  };

  const handleCopyAll = async () => {
    const text = segments.map((s) => s.text).join("\n\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!doc) return;
    const mergedDoc: LearningDocument = {
      ...doc,
      title,
      segments,
      fullText: segments.map((s) => s.text).join("\n\n"),
    };
    triggerTranscriptDownload(mergedDoc, exportFormat);
  };

  const handleTranslate = async () => {
    if (!doc) return;
    setTranslating(true);
    setError(null);
    setSaveNotice(null);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: doc.id, targetLanguage: targetLang }),
      });
      const data = await res.json();
      if (res.ok && data.document) {
        setDoc(data.document);
        setSegments(data.document.segments || []);
        setSaveNotice(`Translated to ${getLanguageMeta(targetLang).name} (${data.provider}).`);
        setTimeout(() => setSaveNotice(null), 3000);
      } else {
        setError(data.error || "Translation failed.");
      }
    } catch {
      setError("Network error while translating.");
    } finally {
      setTranslating(false);
    }
  };

  const matchingCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return 0;
    return segments.filter((s) => s.text.toLowerCase().includes(q)).length;
  }, [segments, searchQuery]);

  if (loading) {
    return (
      <div className="p-12 text-center text-sm text-slate-500">
        Loading transcript editor...
      </div>
    );
  }

  if (!doc) {
    return (
      <Card className="p-8 text-center max-w-lg mx-auto">
        <p className="text-sm font-medium text-slate-900">
          {error || "Document not found."}
        </p>
        <div className="mt-4">
          <Link href="/library">
            <Button variant="outline" size="sm">
              Back to My Library
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  const langMeta = getLanguageMeta(doc.language);
  const hasMediaPlayer = Boolean(doc.mediaUrl);

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Link
            href="/library"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            aria-label="Back to library"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="font-semibold text-slate-900 bg-white"
              aria-label="Document title"
            />
          </div>
          <Badge variant="blue">{langMeta.name}</Badge>
          <Badge variant="neutral">{doc.fileType}</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCopyAll}>
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy All"}
          </Button>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
              className="h-8 bg-white px-2 text-xs font-medium text-slate-700 focus:outline-none border-r border-slate-200"
              aria-label="Export format"
            >
              <option value="txt">TXT</option>
              <option value="srt">SRT</option>
              <option value="vtt">VTT</option>
            </select>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="h-8 bg-white px-2 text-xs font-medium text-slate-700 focus:outline-none border-r border-slate-200"
              aria-label="Target translation language"
            >
              {SUPPORTED_LANGUAGES.filter((l) => l.code !== "auto").map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleTranslate}
              disabled={translating}
              className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 cursor-pointer"
            >
              {translating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Languages className="h-3.5 w-3.5" />
              )}
              Translate
            </button>
          </div>

          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Changes
          </Button>

          <Link href={`/assistant?id=${doc.id}`}>
            <Button variant="secondary" size="sm">
              <Sparkles className="h-3.5 w-3.5" />
              Learning Assistant
            </Button>
          </Link>
        </div>
      </div>

      {saveNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          {saveNotice}
        </div>
      )}

      {(doc.status === "needs_transcription" || doc.status === "error" || error) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p>{error || doc.errorMessage || "Transcription could not be completed automatically."}</p>
          </div>
          {doc.mediaUrl && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleRetryTranscription}
              disabled={retrying}
            >
              {retrying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Retry Transcription
            </Button>
          )}
        </div>
      )}

      {/* Split-Screen Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Panel: Player + Timeline + Timestamp Navigation */}
        <Card className="lg:col-span-5 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Media & Timeline
          </h2>

          {hasMediaPlayer ? (
            <div className="space-y-3">
              {doc.sourceType === "video" ? (
                <video
                  ref={mediaRef as React.RefObject<HTMLVideoElement>}
                  src={doc.mediaUrl}
                  className="w-full rounded-lg bg-slate-950 aspect-video"
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) =>
                    setDuration(e.currentTarget.duration || doc.durationSeconds || 0)
                  }
                  onEnded={() => setIsPlaying(false)}
                />
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center">
                  <audio
                    ref={mediaRef as React.RefObject<HTMLAudioElement>}
                    src={doc.mediaUrl}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) =>
                      setDuration(e.currentTarget.duration || doc.durationSeconds || 0)
                    }
                    onEnded={() => setIsPlaying(false)}
                  />
                  <p className="text-xs font-medium text-slate-600">
                    Audio Player Ready
                  </p>
                </div>
              )}

              {/* Timeline Scrubber */}
              <div className="space-y-1">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                  aria-label="Media timeline"
                />
                <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{formatTimestamp(currentTime)}</span>
                  <span>{formatTimestamp(duration)}</span>
                </div>
              </div>

              {/* Playback Controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => seekTo(currentTime - 10)}
                    aria-label="Rewind 10 seconds"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    10s
                  </Button>
                  <Button type="button" size="sm" onClick={togglePlay}>
                    {isPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    {isPlaying ? "Pause" : "Play"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => seekTo(currentTime + 10)}
                    aria-label="Forward 10 seconds"
                  >
                    10s
                    <RotateCw className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <select
                  value={playbackRate}
                  onChange={(e) => changeRate(Number(e.target.value))}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700"
                  aria-label="Playback speed"
                >
                  {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                    <option key={r} value={r}>
                      {r}x
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : doc.sourceType === "youtube" ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              {doc.youtubeThumbnail && (
                <img
                  src={doc.youtubeThumbnail}
                  alt={doc.title}
                  className="w-full h-40 object-cover rounded-md border border-slate-200"
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <PlaySquare className="h-4 w-4 text-red-600" />
                  YouTube Source
                </span>
                {doc.youtubeUrl && (
                  <a
                    href={doc.youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Open Video
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex items-center gap-3">
              <FileText className="h-5 w-5 text-slate-500 shrink-0" />
              <div className="text-xs text-slate-600">
                <p className="font-medium text-slate-800">
                  {doc.extractionMethod === "document_text_extraction"
                    ? "Extracted Document Text"
                    : "Voice / Text Note"}
                </p>
                <p className="mt-0.5">
                  {doc.pageCount
                    ? `${doc.pageCount} page(s) extracted`
                    : `${segments.length} section(s)`}
                </p>
              </div>
            </div>
          )}

          {/* Timestamp Navigation */}
          <div className="border-t border-slate-100 pt-3">
            <p className="text-xs font-medium text-slate-700 mb-2">
              Timestamp Navigation
            </p>
            <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
              {segments.map((seg, idx) => {
                const isActive =
                  hasMediaPlayer &&
                  currentTime >= seg.start &&
                  (seg.end > seg.start ? currentTime <= seg.end : false);
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => seekTo(seg.start)}
                    className={cn(
                      "w-full text-left rounded-md px-2.5 py-1.5 text-xs transition-colors flex items-start gap-2 cursor-pointer",
                      isActive
                        ? "bg-blue-50 text-blue-800 font-medium"
                        : "hover:bg-slate-50 text-slate-600"
                    )}
                  >
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {seg.start > 0 || seg.end > 0
                        ? formatTimestamp(seg.start)
                        : `#${idx + 1}`}
                    </span>
                    <span className="truncate">{seg.text || "(Empty)"}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Right Panel: Search + Editable Transcript */}
        <Card className="lg:col-span-7 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Transcript Editor
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search within transcript..."
                className="pl-8 h-8 text-xs"
              />
              {searchQuery.trim() && (
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 tabular-nums">
                  {matchingCount}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
            {segments.map((seg, idx) => {
              const isMatch =
                searchQuery.trim() &&
                seg.text.toLowerCase().includes(searchQuery.trim().toLowerCase());
              const isLowConfidence =
                (typeof seg.confidence === "number" && seg.confidence < 0.75) ||
                (seg.lowConfidenceWords && seg.lowConfidenceWords.length > 0);

              return (
                <div
                  key={seg.id}
                  className={cn(
                    "rounded-lg border p-3 transition-colors",
                    isMatch
                      ? "border-blue-400 bg-blue-50/40"
                      : isLowConfidence
                      ? "border-amber-300 bg-amber-50/30"
                      : "border-slate-200 bg-white"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => seekTo(seg.start)}
                        className="font-mono text-[11px] font-medium text-blue-600 hover:underline tabular-nums cursor-pointer"
                      >
                        {seg.start > 0 || seg.end > 0
                          ? `${formatTimestamp(seg.start)} – ${formatTimestamp(seg.end)}`
                          : `Section ${idx + 1}`}
                      </button>
                      {seg.speaker && (
                        <Badge variant="indigo">{seg.speaker}</Badge>
                      )}
                    </div>

                    {isLowConfidence && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                        <AlertTriangle className="h-3 w-3" />
                        Review uncertain words
                        {seg.lowConfidenceWords?.length
                          ? `: ${seg.lowConfidenceWords.slice(0, 3).join(", ")}`
                          : ""}
                      </span>
                    )}
                  </div>

                  <textarea
                    rows={Math.max(2, Math.ceil(seg.text.length / 85))}
                    value={seg.text}
                    onChange={(e) => handleSegmentChange(seg.id, e.target.value)}
                    className="w-full resize-y rounded-md border border-transparent bg-transparent p-1 text-sm text-slate-800 leading-relaxed focus:border-slate-200 focus:bg-white focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
