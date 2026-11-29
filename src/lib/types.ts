export type SourceType = "audio" | "video" | "pdf" | "txt" | "youtube" | "voice";

export type ProcessingStatus =
  | "completed"
  | "processing"
  | "needs_transcription"
  | "error";

export type ExtractionMethod =
  | "whisper_stt"
  | "document_text_extraction"
  | "youtube_captions"
  | "web_speech_api"
  | "wispr_flow"
  | "manual";

export interface WordConfidence {
  word: string;
  start?: number;
  end?: number;
  confidence: number;
}

export interface TranscriptSegment {
  id: string;
  start: number;
  end: number;
  text: string;
  speaker?: string;
  confidence?: number;
  lowConfidenceWords?: string[];
  words?: WordConfidence[];
}

export interface LearningDocument {
  id: string;
  title: string;
  sourceType: SourceType;
  fileType: string;
  language: string;
  accent?: string;
  isCodeMixed?: boolean;
  durationSeconds?: number;
  pageCount?: number;
  processingTimeMs?: number;
  status: ProcessingStatus;
  errorMessage?: string;
  mediaUrl?: string;
  youtubeUrl?: string;
  youtubeThumbnail?: string;
  segments: TranscriptSegment[];
  fullText: string;
  extractionMethod: ExtractionMethod;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  defaultLanguage: string;
  defaultAccent: string;
  enableCodeMixed: boolean;
  sttProvider: "auto" | "openai" | "groq" | "custom";
  llmProvider: "auto" | "openai" | "gemini" | "groq" | "local";
  wisprFlowUrl: string;
  ttsRate: number;
  ttsPitch: number;
}

export interface IntegrationStatus {
  supabaseConfigured: boolean;
  openaiConfigured: boolean;
  groqConfigured: boolean;
  geminiConfigured: boolean;
  customWhisperConfigured: boolean;
  wisprFlowConfigured: boolean;
  ffmpegAvailable: boolean;
}
