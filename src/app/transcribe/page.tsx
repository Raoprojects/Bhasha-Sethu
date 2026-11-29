"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Upload,
  PlaySquare,
  Mic,
  MicOff,
  FileAudio,
  FileVideo,
  FileText,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  ArrowRight,
  Info,
} from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui/primitives";
import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import type { LearningDocument } from "@/lib/types";
import type { YouTubeMetadataResult } from "@/lib/youtube";
import { cn } from "@/lib/utils";

type TabId = "upload" | "youtube" | "voice";

const ACCEPTED_EXTS = [".mp3", ".wav", ".m4a", ".mp4", ".mov", ".pdf", ".txt"];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function TranscribeWorkspaceInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as TabId | null;
  const urlTab: TabId =
    tabParam && ["upload", "youtube", "voice"].includes(tabParam)
      ? tabParam
      : "upload";

  const [overrideTab, setOverrideTab] = useState<TabId | null>(null);
  const activeTab = overrideTab ?? urlTab;
  const setActiveTab = (tab: TabId) => setOverrideTab(tab);

  // Language & accent options
  const [language, setLanguage] = useState("auto");
  const [accent, setAccent] = useState("Bengaluru");
  const [isCodeMixed, setIsCodeMixed] = useState(true);

  // Upload tab state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedDoc, setUploadedDoc] = useState<LearningDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // YouTube tab state
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [ytLoading, setYtLoading] = useState(false);
  const [ytSaving, setYtSaving] = useState(false);
  const [ytPreview, setYtPreview] = useState<YouTubeMetadataResult | null>(null);
  const [ytError, setYtError] = useState<string | null>(null);

  // Voice tab state
  const [voiceLang, setVoiceLang] = useState("kn");
  const [voiceTitle, setVoiceTitle] = useState("");
  const [voiceText, setVoiceText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceSaving, setVoiceSaving] = useState(false);
  const [wisprConfigured, setWisprConfigured] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data?.settings?.defaultLanguage) {
          setLanguage(data.settings.defaultLanguage);
        }
        if (data?.settings?.defaultAccent) {
          setAccent(data.settings.defaultAccent);
        }
        if (typeof data?.settings?.enableCodeMixed === "boolean") {
          setIsCodeMixed(data.settings.enableCodeMixed);
        }
        if (data?.integrations?.wisprFlowConfigured) {
          setWisprConfigured(true);
        }
      })
      .catch(() => {});
  }, []);

  const selectedLangMeta = SUPPORTED_LANGUAGES.find((l) => l.code === language);

  // --- Upload Handlers ---
  const validateAndSetFile = (file: File) => {
    setUploadError(null);
    setUploadedDoc(null);
    const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");
    if (!ACCEPTED_EXTS.includes(ext)) {
      setUploadError(
        `Unsupported file format "${ext}". Please upload MP3, WAV, M4A, MP4, MOV, PDF, or TXT.`
      );
      return;
    }
    if (file.size === 0) {
      setUploadError("The selected file is empty.");
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setUploadError(
        `File is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum allowed size is 100 MB.`
      );
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadSubmit = () => {
    if (!selectedFile) return;
    setUploading(true);
    setUploadProgress(0);
    setUploadError(null);
    setUploadedDoc(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("language", language);
    if (selectedLangMeta?.accents?.length) {
      formData.append("accent", accent);
    }
    formData.append("isCodeMixed", String(isCodeMixed));

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      setUploading(false);
      try {
        const res = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && res.document) {
          setUploadedDoc(res.document);
        } else {
          setUploadError(res.error || "Failed to process the uploaded file.");
        }
      } catch {
        setUploadError("Unexpected server response while processing file.");
      }
    };
    xhr.onerror = () => {
      setUploading(false);
      setUploadError("Network interruption during upload. Please retry.");
    };
    xhr.send(formData);
  };

  // --- YouTube Handlers ---
  const handleYouTubeValidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setYtError(null);
    setYtPreview(null);
    if (!youtubeUrl.trim()) {
      setYtError("Please paste a YouTube video link.");
      return;
    }
    setYtLoading(true);
    try {
      const res = await fetch("/api/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: youtubeUrl, language, save: false }),
      });
      const data = await res.json();
      if (data.preview) {
        setYtPreview(data.preview);
        if (!data.preview.valid || data.preview.error) {
          setYtError(data.preview.error || "Unable to access this YouTube video.");
        }
      } else {
        setYtError(data.error || "Could not validate YouTube URL.");
      }
    } catch {
      setYtError("Network error while checking YouTube video.");
    } finally {
      setYtLoading(false);
    }
  };

  const handleYouTubeSave = async () => {
    if (!youtubeUrl.trim()) return;
    setYtSaving(true);
    setYtError(null);
    try {
      const res = await fetch("/api/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: youtubeUrl, language, save: true }),
      });
      const data = await res.json();
      if (res.ok && data.document) {
        router.push(`/editor/${data.document.id}`);
      } else {
        setYtError(data.error || "Failed to save YouTube transcript.");
      }
    } catch {
      setYtError("Network error while saving YouTube transcript.");
    } finally {
      setYtSaving(false);
    }
  };

  // --- Voice Handlers ---
  const startVoiceRecording = () => {
    setVoiceError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceError(
        "Your browser does not support the Web Speech API. You can still use Wispr Flow desktop dictation directly into the text box below, or use Chrome / Edge for live microphone recognition."
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === voiceLang);
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = langMeta?.speechLocale || "en-IN";

      rec.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const r = event.results[i];
          if (r.isFinal) {
            finalChunk += r[0].transcript + " ";
          } else {
            interimChunk += r[0].transcript;
          }
        }
        if (finalChunk) {
          setVoiceText((prev) => (prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim()));
        }
        setInterimText(interimChunk);
      };

      rec.onerror = (ev) => {
        setIsRecording(false);
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setVoiceError(
            "Microphone permission was denied. Please allow microphone access in your browser settings and click Retry."
          );
        } else if (ev.error === "no-speech") {
          setVoiceError("No speech was detected. Please speak clearly and retry.");
        } else if (ev.error === "network") {
          setVoiceError("Network error during speech recognition. Please check your connection.");
        } else {
          setVoiceError(`Voice recognition error: ${ev.error}`);
        }
      };

      rec.onend = () => {
        setIsRecording(false);
        setInterimText("");
      };

      recognitionRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setVoiceError("Could not start microphone recognition. Please check permissions.");
      setIsRecording(false);
    }
  };

  const stopVoiceRecording = () => {
    recognitionRef.current?.stop();
    setIsRecording(false);
    setInterimText("");
  };

  const handleSaveVoiceTranscript = async () => {
    if (!voiceText.trim()) {
      setVoiceError("Please dictate or enter some text before saving.");
      return;
    }
    setVoiceSaving(true);
    setVoiceError(null);
    try {
      const title =
        voiceTitle.trim() ||
        `Voice Note (${new Date().toLocaleDateString("en-IN")})`;
      const sentences = voiceText
        .split(/(?<=[.!?।])\s+|\n+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const segments = (sentences.length ? sentences : [voiceText.trim()]).map(
        (text, idx) => ({
          id: `voice-${idx + 1}`,
          start: idx * 4,
          end: (idx + 1) * 4,
          text,
          confidence: 0.92,
        })
      );

      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          sourceType: "voice",
          fileType: "VOICE",
          language: voiceLang,
          isCodeMixed,
          status: "completed",
          segments,
          fullText: voiceText.trim(),
          extractionMethod: wisprConfigured ? "wispr_flow" : "web_speech_api",
        }),
      });
      const data = await res.json();
      if (res.ok && data.document) {
        router.push(`/editor/${data.document.id}`);
      } else {
        setVoiceError(data.error || "Failed to save voice note.");
      }
    } catch {
      setVoiceError("Network error while saving voice note.");
    } finally {
      setVoiceSaving(false);
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: React.ElementType }> = [
    { id: "upload", label: "Upload Material", icon: Upload },
    { id: "youtube", label: "YouTube Link", icon: PlaySquare },
    { id: "voice", label: "Voice Input", icon: Mic },
  ];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          New Transcription
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload → Transcribe → Review → Save → Download
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors cursor-pointer",
                active
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB A: UPLOAD MATERIAL */}
      {activeTab === "upload" && (
        <Card className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Spoken / Document Language
              </label>
              <Select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Regional Accent
              </label>
              <Select
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
                disabled={!selectedLangMeta?.accents?.length}
              >
                {selectedLangMeta?.accents?.length ? (
                  selectedLangMeta.accents.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))
                ) : (
                  <option value="">Standard / Auto</option>
                )}
              </Select>
            </div>

            <div className="flex items-end pb-1.5">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isCodeMixed}
                  onChange={(e) => setIsCodeMixed(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Code-mixed (Kanglish / Hinglish)</span>
              </label>
            </div>
          </div>

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) validateAndSetFile(file);
            }}
            className={cn(
              "rounded-xl border-2 border-dashed p-8 text-center transition-colors",
              isDragging
                ? "border-blue-500 bg-blue-50/60"
                : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_EXTS.join(",")}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) validateAndSetFile(file);
              }}
            />
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Upload className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900">
              Drag and drop your learning material here
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Supports MP3, WAV, M4A, MP4, MOV (Whisper STT) and PDF, TXT (Document Text Extraction) up to 100 MB
            </p>
            <div className="mt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Browse Files
              </Button>
            </div>
          </div>

          {/* Selected File Preview */}
          {selectedFile && (
            <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-3.5">
              <div className="flex items-center gap-3 min-w-0">
                {selectedFile.name.match(/\.(mp4|mov)$/i) ? (
                  <FileVideo className="h-5 w-5 text-indigo-600 shrink-0" />
                ) : selectedFile.name.match(/\.(pdf|txt)$/i) ? (
                  <FileText className="h-5 w-5 text-slate-600 shrink-0" />
                ) : (
                  <FileAudio className="h-5 w-5 text-blue-600 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB •{" "}
                    {selectedFile.name.match(/\.(pdf|txt)$/i)
                      ? "Document Text Extraction"
                      : "Audio/Video Speech Transcription"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setUploadedDoc(null);
                  setUploadError(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                aria-label="Remove file"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Upload Progress */}
          {uploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Uploading and processing...</span>
                <span className="tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {uploadError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p>{uploadError}</p>
              </div>
            </div>
          )}

          {uploadedDoc && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-950">
                      {uploadedDoc.title} saved
                    </p>
                    <p className="text-xs text-emerald-800 mt-0.5">
                      Method:{" "}
                      {uploadedDoc.extractionMethod === "document_text_extraction"
                        ? "Document Text Extraction (PDF/TXT)"
                        : "Whisper Speech-to-Text"}
                      {uploadedDoc.status === "needs_transcription" &&
                        " — Media saved; configure STT API key in Settings or edit manually in Editor."}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => router.push(`/editor/${uploadedDoc.id}`)}
                >
                  Open in Editor
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
              {uploadedDoc.errorMessage && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2.5">
                  {uploadedDoc.errorMessage}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              onClick={handleUploadSubmit}
              disabled={!selectedFile || uploading}
              size="lg"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : selectedFile?.name.match(/\.(pdf|txt)$/i) ? (
                "Extract Text & Save"
              ) : (
                "Upload & Transcribe"
              )}
            </Button>
          </div>
        </Card>
      )}

      {/* TAB B: YOUTUBE LINK */}
      {activeTab === "youtube" && (
        <Card className="p-6 space-y-5">
          <form onSubmit={handleYouTubeValidate} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                YouTube Video URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="Paste your YouTube video link here..."
                  className="flex-1"
                />
                <Button type="submit" disabled={ytLoading} variant="outline">
                  {ytLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Checking...
                    </>
                  ) : (
                    "Check Video"
                  )}
                </Button>
              </div>
            </div>

            <div className="w-full sm:w-64">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Preferred Caption Language
              </label>
              <Select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </Select>
            </div>
          </form>

          {ytError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p>{ytError}</p>
            </div>
          )}

          {ytPreview?.valid && ytPreview.title && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row gap-4 items-start">
              {ytPreview.thumbnailUrl && (
                <img
                  src={ytPreview.thumbnailUrl}
                  alt={ytPreview.title}
                  className="w-full sm:w-44 h-26 object-cover rounded-lg border border-slate-200 shrink-0"
                />
              )}
              <div className="flex-1 min-w-0 space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  {ytPreview.title}
                </h3>
                {ytPreview.authorName && (
                  <p className="text-xs text-slate-500">
                    Channel: {ytPreview.authorName}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {ytPreview.captionsAvailable ? (
                    <Badge variant="green">
                      Captions Available ({ytPreview.captionLanguage || "auto"})
                    </Badge>
                  ) : (
                    <Badge variant="amber">No Public Captions</Badge>
                  )}
                </div>
                {ytPreview.captionsAvailable && (
                  <div className="pt-2">
                    <Button
                      onClick={handleYouTubeSave}
                      disabled={ytSaving}
                      size="sm"
                    >
                      {ytSaving ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          Import Captions & Open Editor
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* TAB C: VOICE INPUT */}
      {activeTab === "voice" && (
        <Card className="p-6 space-y-5">
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" />
            <p>
              {wisprConfigured
                ? "Wispr Flow connector is active. You can also dictate directly using your browser microphone."
                : "Microphone dictation uses your browser's Web Speech API. If you use the Wispr Flow desktop app, you can also dictate directly into the text area below."}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Dictation Language
              </label>
              <Select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                disabled={isRecording}
              >
                {SUPPORTED_LANGUAGES.filter((l) => l.code !== "auto").map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Note Title
              </label>
              <Input
                value={voiceTitle}
                onChange={(e) => setVoiceTitle(e.target.value)}
                placeholder="e.g., Physics Lecture Notes in Kannada"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isRecording ? (
              <Button onClick={startVoiceRecording} size="lg">
                <Mic className="h-4 w-4" />
                Start Speaking
              </Button>
            ) : (
              <Button onClick={stopVoiceRecording} variant="danger" size="lg">
                <MicOff className="h-4 w-4" />
                Stop Recording
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => {
                setVoiceText("");
                setInterimText("");
                setVoiceError(null);
              }}
              disabled={isRecording}
            >
              <RotateCcw className="h-4 w-4" />
              Retry Input
            </Button>

            {isRecording && (
              <span className="inline-flex items-center gap-2 text-xs font-medium text-red-600">
                <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse" />
                Listening...
              </span>
            )}
          </div>

          {voiceError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p>{voiceError}</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Recognized Text (Editable)
            </label>
            <textarea
              rows={7}
              value={interimText ? `${voiceText} ${interimText}`.trim() : voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
              placeholder="Click 'Start Speaking' and speak naturally, or dictate with Wispr Flow here..."
              className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex justify-end">
            <Button
              onClick={handleSaveVoiceTranscript}
              disabled={!voiceText.trim() || voiceSaving || isRecording}
              size="lg"
            >
              {voiceSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save & Open in Editor"
              )}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

export default function TranscribePage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading transcription workspace...
        </div>
      }
    >
      <TranscribeWorkspaceInner />
    </Suspense>
  );
}
