-- Bhasha Sethu Supabase Schema
-- Run this in your Supabase SQL Editor when connecting a Supabase project.

create table if not exists public.documents (
  id text primary key,
  title text not null,
  source_type text not null check (source_type in ('audio', 'video', 'pdf', 'txt', 'youtube', 'voice')),
  file_type text not null,
  language text not null default 'auto',
  accent text,
  is_code_mixed boolean not null default false,
  duration_seconds integer,
  page_count integer,
  processing_time_ms integer,
  status text not null check (status in ('completed', 'processing', 'needs_transcription', 'error')),
  error_message text,
  media_url text,
  youtube_url text,
  youtube_thumbnail text,
  segments jsonb not null default '[]'::jsonb,
  full_text text not null default '',
  extraction_method text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists documents_created_at_idx on public.documents (created_at desc);
create index if not exists documents_language_idx on public.documents (language);

-- Create a public or signed storage bucket for uploaded media
insert into storage.buckets (id, name, public)
values ('bhasha-sethu-media', 'bhasha-sethu-media', true)
on conflict (id) do nothing;
