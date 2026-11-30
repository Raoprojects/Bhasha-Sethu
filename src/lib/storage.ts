import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getConfiguredEnv } from "./env";
import type { AppSettings, IntegrationStatus, LearningDocument } from "./types";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "bhasha-sethu-data")
  : path.join(process.cwd(), ".data");
const DOCS_FILE = path.join(DATA_DIR, "documents.json");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

const DEFAULT_SETTINGS: AppSettings = {
  defaultLanguage: "auto",
  defaultAccent: "Bengaluru",
  enableCodeMixed: true,
  sttProvider: "auto",
  llmProvider: "auto",
  wisprFlowUrl: "",
  ttsRate: 1,
  ttsPitch: 1,
};

function getSupabaseClient(): SupabaseClient | null {
  const url = getConfiguredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key =
    getConfiguredEnv("SUPABASE_SERVICE_ROLE_KEY") ||
    getConfiguredEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function ensureDataDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

async function readLocalDocuments(): Promise<LearningDocument[]> {
  await ensureDataDirs();
  try {
    const raw = await fs.readFile(DOCS_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  await ensureDataDirs();
  const tmpPath = `${filePath}.${Date.now()}-${Math.random().toString(36).slice(2, 7)}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpPath, filePath);
}

async function writeLocalDocuments(docs: LearningDocument[]): Promise<void> {
  await writeJsonAtomic(DOCS_FILE, docs);
}

function mapRowToDocument(row: Record<string, unknown>): LearningDocument {
  return {
    id: String(row.id),
    title: String(row.title),
    sourceType: row.source_type as LearningDocument["sourceType"],
    fileType: String(row.file_type),
    language: String(row.language ?? "auto"),
    accent: row.accent ? String(row.accent) : undefined,
    isCodeMixed: Boolean(row.is_code_mixed),
    durationSeconds:
      typeof row.duration_seconds === "number" ? row.duration_seconds : undefined,
    pageCount: typeof row.page_count === "number" ? row.page_count : undefined,
    processingTimeMs:
      typeof row.processing_time_ms === "number"
        ? row.processing_time_ms
        : undefined,
    status: row.status as LearningDocument["status"],
    errorMessage: row.error_message ? String(row.error_message) : undefined,
    mediaUrl: row.media_url ? String(row.media_url) : undefined,
    youtubeUrl: row.youtube_url ? String(row.youtube_url) : undefined,
    youtubeThumbnail: row.youtube_thumbnail
      ? String(row.youtube_thumbnail)
      : undefined,
    segments: Array.isArray(row.segments) ? row.segments : [],
    fullText: String(row.full_text ?? ""),
    extractionMethod:
      row.extraction_method as LearningDocument["extractionMethod"],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDocumentToRow(doc: LearningDocument): Record<string, unknown> {
  return {
    id: doc.id,
    title: doc.title,
    source_type: doc.sourceType,
    file_type: doc.fileType,
    language: doc.language,
    accent: doc.accent ?? null,
    is_code_mixed: Boolean(doc.isCodeMixed),
    duration_seconds: doc.durationSeconds ?? null,
    page_count: doc.pageCount ?? null,
    processing_time_ms: doc.processingTimeMs ?? null,
    status: doc.status,
    error_message: doc.errorMessage ?? null,
    media_url: doc.mediaUrl ?? null,
    youtube_url: doc.youtubeUrl ?? null,
    youtube_thumbnail: doc.youtubeThumbnail ?? null,
    segments: doc.segments,
    full_text: doc.fullText,
    extraction_method: doc.extractionMethod,
    created_at: doc.createdAt,
    updated_at: doc.updatedAt,
  };
}

export async function listDocuments(): Promise<LearningDocument[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("documents")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) {
      return data.map((row) => mapRowToDocument(row as Record<string, unknown>));
    }
  }
  const docs = await readLocalDocuments();
  return docs.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function getDocument(id: string): Promise<LearningDocument | null> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("documents")
      .select("*")
      .eq("id", id)
      .single();
    if (!error && data) {
      return mapRowToDocument(data as Record<string, unknown>);
    }
  }
  const docs = await readLocalDocuments();
  return docs.find((d) => d.id === id) ?? null;
}

export async function saveDocument(
  doc: LearningDocument
): Promise<LearningDocument> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("documents")
      .upsert(mapDocumentToRow(doc))
      .select("*")
      .single();
    if (!error && data) {
      return mapRowToDocument(data as Record<string, unknown>);
    }
  }
  const docs = await readLocalDocuments();
  const idx = docs.findIndex((d) => d.id === doc.id);
  if (idx >= 0) {
    docs[idx] = doc;
  } else {
    docs.unshift(doc);
  }
  await writeLocalDocuments(docs);
  return doc;
}

export async function deleteDocument(id: string): Promise<boolean> {
  const existing = await getDocument(id);
  const supabase = getSupabaseClient();
  let deletedFromSupabase = false;

  if (supabase) {
    const { error } = await supabase.from("documents").delete().eq("id", id);
    if (!error) {
      deletedFromSupabase = true;
      if (existing?.mediaUrl) {
        const storageName = path.basename(existing.mediaUrl.split("?")[0]);
        if (storageName) {
          await supabase.storage
            .from("bhasha-sethu-media")
            .remove([storageName])
            .catch(() => {});
        }
      }
    }
  }

  if (!deletedFromSupabase) {
    const docs = await readLocalDocuments();
    const filtered = docs.filter((d) => d.id !== id);
    if (filtered.length === docs.length) return false;
    await writeLocalDocuments(filtered);
  }

  if (existing?.mediaUrl) {
    const safeName = path.basename(existing.mediaUrl.split("?")[0]);
    if (safeName) {
      await fs.rm(path.join(UPLOADS_DIR, safeName), { force: true }).catch(() => {});
    }
  }
  return true;
}

export async function saveMediaFile(
  filename: string,
  buffer: Buffer,
  contentType: string
): Promise<{ mediaUrl: string; localPath: string }> {
  await ensureDataDirs();
  const safeName = `${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const localPath = path.join(UPLOADS_DIR, safeName);
  await fs.writeFile(localPath, buffer);

  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.storage
      .from("bhasha-sethu-media")
      .upload(safeName, buffer, { contentType, upsert: true });
    if (!error) {
      const { data } = supabase.storage
        .from("bhasha-sethu-media")
        .getPublicUrl(safeName);
      if (data?.publicUrl) {
        return { mediaUrl: data.publicUrl, localPath };
      }
    }
  }

  return { mediaUrl: `/api/media/${safeName}`, localPath };
}

export function getLocalMediaPath(filename: string): string {
  return path.join(UPLOADS_DIR, path.basename(filename));
}

export async function getSettings(): Promise<AppSettings> {
  await ensureDataDirs();
  try {
    const raw = await fs.readFile(SETTINGS_FILE, "utf-8");
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(
  partial: Partial<AppSettings>
): Promise<AppSettings> {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await writeJsonAtomic(SETTINGS_FILE, next);
  return next;
}

export function getIntegrationStatus(): IntegrationStatus {
  let ffmpegAvailable = false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ffmpegPath = require("ffmpeg-static");
    ffmpegAvailable = Boolean(ffmpegPath);
  } catch {
    ffmpegAvailable = false;
  }

  return {
    supabaseConfigured: Boolean(
      getConfiguredEnv("NEXT_PUBLIC_SUPABASE_URL") &&
        (getConfiguredEnv("SUPABASE_SERVICE_ROLE_KEY") ||
          getConfiguredEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"))
    ),
    openaiConfigured: Boolean(getConfiguredEnv("OPENAI_API_KEY")),
    groqConfigured: Boolean(getConfiguredEnv("GROQ_API_KEY")),
    geminiConfigured: Boolean(getConfiguredEnv("GEMINI_API_KEY")),
    customWhisperConfigured: Boolean(getConfiguredEnv("WHISPER_API_URL")),
    wisprFlowConfigured: Boolean(
      getConfiguredEnv("WISPR_FLOW_API_URL") && getConfiguredEnv("WISPR_FLOW_API_KEY")
    ),
    ffmpegAvailable,
  };
}
