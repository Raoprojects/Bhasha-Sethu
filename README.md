# Bhasha Sethu

**Learn Without Language Barriers.**

Bhasha Sethu is a voice-first multilingual learning and transcription platform built with Next.js, React, TypeScript, and Tailwind CSS. It helps students, educators, YouTube learners, and content creators turn lectures, audio/video files, PDFs, and voice notes into accessible, editable transcripts and study materials.

---

## Supported Languages

- **Kannada** (Bengaluru, Mysuru, and North Karnataka accents, plus **Kanglish** code-mixed speech)
- **Hindi** (including **Hinglish** code-mixed speech)
- **Tamil**
- **Telugu**
- **Malayalam**
- **English (Indian English)**
- **Marathi**
- **Bengali**
- **Automatic Language Detection**

---

## Core Features

- **Dashboard**: Track total transcriptions, languages used, processing time, saved documents, and recent projects.
- **New Transcription Workspace**:
  - **Upload Material**: Drag-and-drop `MP3`, `WAV`, `M4A`, `MP4`, `MOV`, `PDF`, and `TXT` files (up to 100 MB). Uses `ffmpeg-static` + Whisper STT for audio/video, and `unpdf` / UTF-8 extraction for PDF/TXT documents.
  - **YouTube Link**: Validates YouTube URLs, fetches public metadata and available caption tracks, and handles private/captionless videos gracefully.
  - **Voice Input**: Supports **Wispr Flow** (when configured or via desktop dictation) with a built-in browser **Web Speech API** microphone fallback.
- **Split-Screen Transcript Editor**: Audio/video player with speed control (`0.75x`–`2x`), timeline scrubber, clickable timestamp navigation, search-within-transcript, low-confidence indicators, inline editing, and `TXT`, `SRT`, and `VTT` export.
- **Learning Assistant**: Grounded Q&A, summaries, key points, technical term explanations, MCQs, and revision notes with voice input and spoken TTS playback.
- **My Library & Settings**: Search and filter saved resources, manage language/accent defaults, and inspect service status.

---

## How to Download & Run Locally

### 1. Prerequisites

- **Node.js** 20+ and **npm** (comes with Node.js)
- **Git**

### 2. Clone the Repository

```bash
git clone https://github.com/Raoprojects/Bhasha-Sethu.git
cd Bhasha-Sethu
```

### 3. Install Dependencies

```bash
npm install
```

> `ffmpeg-static` is included as a dependency for server-side media duration probing and audio extraction.

### 4. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Open `.env.local` and configure the keys you want to use:

```env
# Supabase Database & Storage (Optional - falls back to local .data/ storage if unset)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Speech-to-Text (Whisper)
OPENAI_API_KEY=
GROQ_API_KEY=
WHISPER_API_URL=

# Learning Assistant LLM & Translation (Optional - falls back to local extractive mode if unset)
GEMINI_API_KEY=

# Wispr Flow (Optional - falls back to browser SpeechRecognition)
WISPR_FLOW_API_URL=
WISPR_FLOW_API_KEY=
```

> **Note:** Bhasha Sethu works out of the box without any external keys using local `.data/` persistence, PDF/TXT extraction, YouTube public captions, browser Web Speech API dictation, and the Local Extractive Study Engine. Add `OPENAI_API_KEY` or `GROQ_API_KEY` to enable server-side Whisper transcription for audio/video files, and `GEMINI_API_KEY` / `OPENAI_API_KEY` for multilingual AI explanations.

#### Optional: Supabase Setup
If you connect a Supabase project, run [supabase/schema.sql](supabase/schema.sql) in your Supabase SQL Editor to create the `documents` table and `bhasha-sethu-media` storage bucket.

### 5. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 6. Production Build

```bash
npm run build
npm run start
```
