"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileAudio,
  Languages,
  Clock,
  FolderCheck,
  Upload,
  PlaySquare,
  Mic,
  FilePlus2,
  ArrowRight,
  FileText,
  Video,
  Sparkles,
} from "lucide-react";
import { Card, Badge, Button } from "@/components/ui/primitives";
import { getLanguageMeta } from "@/lib/languages";
import type { LearningDocument } from "@/lib/types";
import { formatDate, formatDuration, formatProcessingTime } from "@/lib/utils";

export default function DashboardPage() {
  const [documents, setDocuments] = useState<LearningDocument[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/documents")
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data.documents)) {
          setDocuments(data.documents);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const totalTranscriptions = documents.length;
  const languagesUsed = new Set(
    documents
      .map((d) => d.language)
      .filter((l) => l && l !== "auto")
  ).size;
  const totalProcessingMs = documents.reduce(
    (sum, d) => sum + (d.processingTimeMs || 0),
    0
  );
  const savedDocuments = documents.filter((d) => d.status === "completed").length;

  const stats = [
    {
      label: "Total Transcriptions",
      value: String(totalTranscriptions),
      icon: FileAudio,
      tone: "text-blue-600 bg-blue-50",
    },
    {
      label: "Languages Used",
      value: String(languagesUsed),
      icon: Languages,
      tone: "text-indigo-600 bg-indigo-50",
    },
    {
      label: "Processing Time",
      value: totalProcessingMs > 0 ? formatProcessingTime(totalProcessingMs) : "0s",
      icon: Clock,
      tone: "text-blue-600 bg-blue-50",
    },
    {
      label: "Saved Documents",
      value: String(savedDocuments),
      icon: FolderCheck,
      tone: "text-indigo-600 bg-indigo-50",
    },
  ];

  const actions = [
    {
      title: "Upload Material",
      description: "MP3, WAV, M4A, MP4, MOV, PDF, or TXT files",
      href: "/transcribe?tab=upload",
      icon: Upload,
      accent: "bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-sm shadow-blue-600/20",
    },
    {
      title: "Paste YouTube Link",
      description: "Extract metadata & accessible captions",
      href: "/transcribe?tab=youtube",
      icon: PlaySquare,
      accent: "bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-sm shadow-rose-500/20",
    },
    {
      title: "Record with Voice",
      description: "Dictate naturally in your regional language",
      href: "/transcribe?tab=voice",
      icon: Mic,
      accent: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-600/20",
    },
    {
      title: "New Transcription",
      description: "Open the full transcription workspace",
      href: "/transcribe",
      icon: FilePlus2,
      accent: "bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20",
    },
  ];

  const recent = documents.slice(0, 6);

  const statusBadge = (status: LearningDocument["status"]) => {
    if (status === "completed") return <Badge variant="green">Completed</Badge>;
    if (status === "processing") return <Badge variant="blue">Processing</Badge>;
    if (status === "needs_transcription")
      return <Badge variant="amber">Needs Transcription</Badge>;
    return <Badge variant="red">Error</Badge>;
  };

  const sourceIcon = (type: LearningDocument["sourceType"]) => {
    if (type === "video") return <Video className="h-4 w-4 text-indigo-600 shrink-0" />;
    if (type === "youtube") return <PlaySquare className="h-4 w-4 text-red-600 shrink-0" />;
    if (type === "voice") return <Mic className="h-4 w-4 text-blue-600 shrink-0" />;
    if (type === "pdf" || type === "txt")
      return <FileText className="h-4 w-4 text-slate-600 shrink-0" />;
    return <FileAudio className="h-4 w-4 text-blue-600 shrink-0" />;
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-white via-blue-50/50 to-indigo-50/80 p-6 sm:p-7 shadow-[0_2px_10px_rgba(37,99,235,0.06)]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-3 py-1 text-[11px] font-medium text-indigo-700 shadow-2xs">
              <Sparkles className="h-3 w-3 text-indigo-600" />
              Voice-First Multilingual Learning Workspace
            </div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
              Your Learning Workspace
            </h1>
            <p className="text-sm text-slate-600 max-w-xl">
              Turn lectures, YouTube videos, PDFs, and regional voice notes into searchable transcripts and AI study guides.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link href="/assistant">
              <Button variant="outline" size="md">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                Ask Assistant
              </Button>
            </Link>
            <Link href="/transcribe">
              <Button size="md">
                <FilePlus2 className="h-4 w-4" />
                New Transcription
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Compact Statistic Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card
              key={stat.label}
              className="p-4 flex items-center justify-between h-24 transition-all hover:border-slate-300/90 hover:shadow-sm"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 truncate">
                  {stat.label}
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {loading ? "—" : stat.value}
                </p>
              </div>
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/5 ${stat.tone}`}
              >
                <Icon className="h-5 w-5" />
              </div>
            </Card>
          );
        })}
      </section>

      {/* Primary Action Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <Link key={action.title} href={action.href} className="group block">
              <Card className="p-5 h-38 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300/90 hover:shadow-md hover:shadow-blue-600/5">
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${action.accent}`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-600" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 truncate">
                    {action.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                    {action.description}
                  </p>
                </div>
              </Card>
            </Link>
          );
        })}
      </section>

      {/* Recent Projects */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Recent Projects
            </h2>
            <p className="text-xs text-slate-500">
              Your latest transcriptions, extracted documents, and voice notes.
            </p>
          </div>
          <Link href="/library">
            <Button variant="outline" size="sm">
              View All
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading recent projects...
          </div>
        ) : recent.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              No projects yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Upload an audio/video lecture, PDF/TXT document, YouTube link, or record with voice to get started.
            </p>
            <div className="mt-4">
              <Link href="/transcribe">
                <Button size="sm">Start Your First Transcription</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-5">Filename</th>
                  <th className="py-2.5 px-4">Language</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Duration / Pages</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recent.map((doc) => {
                  const lang = getLanguageMeta(doc.language);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 max-w-[260px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {sourceIcon(doc.sourceType)}
                          <span className="font-medium text-slate-900 truncate">
                            {doc.title}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        {lang.name}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500 tabular-nums">
                        {formatDate(doc.createdAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500 tabular-nums">
                        {doc.pageCount
                          ? `${doc.pageCount} pg${doc.pageCount > 1 ? "s" : ""}`
                          : formatDuration(doc.durationSeconds)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {statusBadge(doc.status)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <Link href={`/editor/${doc.id}`}>
                          <Button variant="outline" size="sm">
                            Open
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
