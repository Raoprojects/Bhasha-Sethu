"use client";

import React, { useEffect, useState } from "react";
import { Save, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui/primitives";
import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import type { AppSettings, IntegrationStatus } from "@/lib/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.settings) setSettings(data.settings);
        if (data.integrations) setIntegrations(data.integrations);
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2500);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading settings...
      </div>
    );
  }

  const integrationRows = [
    {
      name: "Supabase Database & Storage",
      env: "NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY",
      active: integrations?.supabaseConfigured,
      fallback: "Local .data/ persistence active",
    },
    {
      name: "FFmpeg Media Processing",
      env: "ffmpeg-static",
      active: integrations?.ffmpegAvailable,
      fallback: "Not detected",
    },
    {
      name: "OpenAI Whisper STT",
      env: "OPENAI_API_KEY",
      active: integrations?.openaiConfigured,
      fallback: "Not configured",
    },
    {
      name: "Groq Whisper STT",
      env: "GROQ_API_KEY",
      active: integrations?.groqConfigured,
      fallback: "Not configured",
    },
    {
      name: "Gemini Learning Assistant",
      env: "GEMINI_API_KEY",
      active: integrations?.geminiConfigured,
      fallback: "Local Extractive Mode active",
    },
    {
      name: "Wispr Flow API Connector",
      env: "WISPR_FLOW_API_URL, WISPR_FLOW_API_KEY",
      active: integrations?.wisprFlowConfigured,
      fallback: "Browser Web Speech API fallback active",
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure default language preferences, regional accents, and inspect connected services.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card className="p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900">
            Language & Speech Preferences
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Default Language
              </label>
              <Select
                value={settings.defaultLanguage}
                onChange={(e) =>
                  setSettings({ ...settings, defaultLanguage: e.target.value })
                }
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
                Default Kannada / Regional Accent
              </label>
              <Select
                value={settings.defaultAccent}
                onChange={(e) =>
                  setSettings({ ...settings, defaultAccent: e.target.value })
                }
              >
                <option value="Bengaluru">Bengaluru</option>
                <option value="Mysuru">Mysuru</option>
                <option value="North Karnataka">North Karnataka</option>
                <option value="Indian English">Indian English</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Preferred Whisper STT Provider
              </label>
              <Select
                value={settings.sttProvider}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    sttProvider: e.target.value as AppSettings["sttProvider"],
                  })
                }
              >
                <option value="auto">Auto (Groq → OpenAI → Custom)</option>
                <option value="openai">OpenAI Whisper</option>
                <option value="groq">Groq Whisper</option>
                <option value="custom">Custom Whisper Endpoint</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Learning Assistant Engine
              </label>
              <Select
                value={settings.llmProvider}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    llmProvider: e.target.value as AppSettings["llmProvider"],
                  })
                }
              >
                <option value="auto">Auto (Gemini → OpenAI → Groq → Local)</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="groq">Groq</option>
                <option value="local">Local Extractive Engine</option>
              </Select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.enableCodeMixed}
              onChange={(e) =>
                setSettings({ ...settings, enableCodeMixed: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <span>Enable code-mixed speech recognition (Kanglish / Hinglish) by default</span>
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Wispr Flow Endpoint (Optional)
            </label>
            <Input
              value={settings.wisprFlowUrl}
              onChange={(e) =>
                setSettings({ ...settings, wisprFlowUrl: e.target.value })
              }
              placeholder="https://..."
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="text-xs font-medium text-emerald-700">
                Settings saved successfully.
              </span>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Preferences
            </Button>
          </div>
        </Card>
      </form>

      {/* Integration Status */}
      <Card className="p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Environment & Service Status
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            API credentials are kept securely in server environment variables (<code>.env.local</code>).
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {integrationRows.map((row) => (
            <div
              key={row.name}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{row.name}</p>
                <p className="text-xs text-slate-500 font-mono">{row.env}</p>
              </div>
              {row.active ? (
                <Badge variant="green" className="gap-1 w-fit">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Connected
                </Badge>
              ) : (
                <Badge variant="neutral" className="gap-1 w-fit">
                  <XCircle className="h-3.5 w-3.5 text-slate-400" />
                  {row.fallback}
                </Badge>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
