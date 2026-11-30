<div align="center">

# 🌐 Bhasha Sethu

### **Learn Without Language Barriers.**

*A voice-first multilingual learning, transcription, and grounded AI study platform built for Indian regional languages and code-mixed speech.*

<p>
  <img src="https://img.shields.io/badge/Next.js-16.4-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Whisper_STT-Groq_%7C_OpenAI-F55036?style=for-the-badge" alt="Whisper STT" />
  <img src="https://img.shields.io/badge/AI_Assistant-Gemini_%7C_Groq_%7C_OpenAI-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Learning Assistant" />
</p>

**ಕನ್ನಡ • हिन्दी • தமிழ் • తెలుగు • മലയാളം • मराठी • বাংলা • Indian English**

</div>

---

## ✨ Overview

**Bhasha Sethu** helps students, educators, YouTube learners, and creators convert lectures, audio/video files, PDFs, YouTube lessons, and regional voice notes into searchable, timestamped transcripts and grounded multilingual study guides.

It runs **out of the box** with local `.data/` storage and automatic fallbacks, and scales seamlessly when paired with **Groq**, **Google Gemini**, **OpenAI**, or **Supabase**.

---

## 🏗️ Architecture & Pipeline

```mermaid
flowchart LR
    subgraph Inputs ["📥 Learning Sources"]
        A["Audio / Video<br/>MP3, WAV, M4A, MP4, MOV"]
        B["Documents<br/>PDF, TXT"]
        C["YouTube Links<br/>Public Captions"]
        D["Voice Dictation<br/>Web Speech / Wispr Flow"]
    end

    subgraph Engine ["⚙️ Processing Layer"]
        E["FFmpeg Audio Extraction<br/>+ 20-Min Auto-Chunking"]
        F["Whisper STT<br/>Groq / OpenAI / Custom"]
        G["unpdf / UTF-8<br/>Text Extraction"]
        H["InnerTube + HTML<br/>XML / SRV3 / JSON3 Parser"]
    end

    subgraph Workspace ["🎓 Workspace & AI"]
        I["Split-Screen Transcript Editor<br/>Audio Sync • Confidence • TXT/SRT/VTT"]
        J["Grounded Learning Assistant<br/>Gemini / Groq / OpenAI / Local Extractive"]
        K[("Storage<br/>Local .data/ or Supabase")]
    end

    A --> E --> F --> I
    B --> G --> I
    C --> H --> I
    D --> I
    I <--> K
    K --> J
```

---

## 🗣️ Supported Languages & Code-Mixing

| Language | Native Script | Regional Accents / Code-Mixing Support |
| :--- | :--- | :--- |
| **Kannada** | ಕನ್ನಡ | Bengaluru, Mysuru, North Karnataka + **Kanglish** |
| **Hindi** | हिन्दी | Standard Hindi + **Hinglish** |
| **Tamil** | தமிழ் | Standard Tamil + **Tanglish** |
| **Telugu** | తెలుగు | Standard Telugu |
| **Malayalam** | മലയാളം | Standard Malayalam |
| **English (India)** | Indian English | Regional Indian English |
| **Marathi** | मराठी | Standard Marathi |
| **Bengali** | বাংলা | Standard Bengali |
| **Auto Detect** | Automatic | Automatic language identification |

---

## 🚀 Core Features

- **📊 Learning Workspace Dashboard**: Track total transcriptions, languages used, processing time, saved documents, and quick-start actions.
- **🎙️ Multi-Source Transcription (`/transcribe`)**:
  - **Upload Material**: Drag-and-drop `MP3`, `WAV`, `M4A`, `MP4`, `MOV`, `PDF`, and `TXT` files up to **100 MB**. Uses `ffmpeg-static` for audio extraction and automatic 20-minute chunking for long media (>20 MB) so Whisper API limits never block long lectures, plus `unpdf` for PDFs.
  - **YouTube Link**: Extracts video metadata and public captions via YouTube InnerTube & watch-page fallbacks (`XML`, `SRV3`, and `JSON3`).
  - **Voice Input**: Live browser **Web Speech API** dictation and **Wispr Flow** desktop compatibility.
- **🎬 Split-Screen Transcript Editor (`/editor/[id]`)**: Synced audio/video playback (`0.75x`–`2x`), clickable timestamps, in-transcript search, low-confidence word highlights, inline editing, retry transcription, and `TXT`, `SRT`, and `VTT` export.
- **🧠 Grounded Learning Assistant (`/assistant`)**: Multi-turn chat grounded strictly in your saved material, smart relevant-context retrieval for long documents, quick prompts (summaries, MCQs, key points, vocabulary, regional-language explanations), voice questions, and configurable browser TTS playback (`ttsRate` / `ttsPitch`).
- **📚 Library & Settings (`/library`, `/settings`)**: Search/filter saved resources, inspect active API integrations, and configure default language, accent, STT/LLM providers, and speech settings.

---

## 🛠️ Quick Start

### Option A: One-Command Start with Docker (No `.env` or API Keys Required)

```bash
git clone https://github.com/Raoprojects/Bhasha-Sethu.git
cd Bhasha-Sethu
docker compose up --build
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser. All core workspace features start immediately with local `.data/` persistence and no secret keys.

---

### Option B: Run Locally with Node.js

#### 1. Prerequisites
- **Node.js 20+** and **npm**
- **Git**

#### 2. Clone & Install
```bash
git clone https://github.com/Raoprojects/Bhasha-Sethu.git
cd Bhasha-Sethu
npm install
```
> **Windows PowerShell note:** If script execution is restricted, use `npm.cmd install`, `npm.cmd run dev`, etc.

#### 3. Configure Environment Variables *(Optional)*
Bhasha Sethu starts **without** a `.env` file. If you want to attach external AI or storage providers, copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Replace the placeholder values for the integrations you want to enable:

```env
# Speech-to-Text (Whisper) — optional (audio uploads save as needs_transcription if unset)
GROQ_API_KEY=your_groq_api_key_here
GROQ_WHISPER_MODEL=whisper-large-v3-turbo
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_WHISPER_MODEL=whisper-1
WHISPER_API_URL=your_custom_whisper_url_here
WHISPER_API_KEY=your_custom_whisper_api_key_here
WHISPER_MODEL=whisper-1

# Learning Assistant LLM — optional (falls back to Local Extractive Mode if unset)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.1-flash-lite-preview
OPENAI_MODEL=gpt-4o-mini
GROQ_MODEL=openai/gpt-oss-120b

# Supabase Database & Storage — optional (stores data locally in .data/ if unset)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# Wispr Flow — optional (falls back to browser Web Speech API if unset)
WISPR_FLOW_API_URL=your_wispr_flow_api_url_here
WISPR_FLOW_API_KEY=your_wispr_flow_api_key_here
```

> **Zero-Key Local Mode:** Bhasha Sethu works without external APIs or a `.env` file using `.data/` persistence, `unpdf` PDF extraction, YouTube public captions, browser Web Speech API, and the Local Extractive Engine. Features requiring external keys display clear configuration status in Settings and Upload results.

#### Optional: Supabase Setup
If connecting Supabase, run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor to provision the `documents` table and `bhasha-sethu-media` storage bucket.

#### 4. Run Locally
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

#### 5. Production Build & Lint
```bash
npm run lint
npm run build
npm run start
```

---

## 📁 Project Structure

```text
Bhasha-Sethu/
├── src/
│   ├── app/
│   │   ├── api/            # Upload, YouTube, Assistant, Documents, Media Streaming, Settings
│   │   ├── assistant/      # Grounded AI Study Companion UI
│   │   ├── editor/[id]/    # Split-screen media player & transcript editor
│   │   ├── library/        # Saved materials library & filters
│   │   ├── settings/       # Language, provider, TTS, and integration status
│   │   ├── transcribe/     # Multi-source upload, YouTube, and voice workspace
│   │   └── page.tsx        # Main Dashboard
│   ├── components/         # AppShell navigation & UI primitives
│   └── lib/                # STT chunking, Assistant LLM router, YouTube parser, Storage, FFmpeg
├── supabase/schema.sql     # Optional PostgreSQL & Storage schema
├── .env.example            # Environment variable template
└── next.config.ts
```
