"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Copy,
  Check,
  Download,
  Trash2,
  ExternalLink,
  Pencil,
  FilePlus2,
} from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui/primitives";
import { triggerTranscriptDownload } from "@/lib/export";
import { getLanguageMeta, SUPPORTED_LANGUAGES } from "@/lib/languages";
import type { LearningDocument } from "@/lib/types";
import { formatDate, formatDuration } from "@/lib/utils";

export default function LibraryPage() {
  const [documents, setDocuments] = useState<LearningDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      const matchesLang =
        languageFilter === "all" || doc.language === languageFilter;
      const matchesSearch =
        !q ||
        doc.title.toLowerCase().includes(q) ||
        doc.fullText.toLowerCase().includes(q) ||
        doc.fileType.toLowerCase().includes(q);
      return matchesLang && matchesSearch;
    });
  }, [documents, search, languageFilter]);

  const handleCopy = async (doc: LearningDocument) => {
    await navigator.clipboard.writeText(doc.fullText || "");
    setCopiedId(doc.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== id));
      }
    } finally {
      setDeletingId(null);
    }
  };

  const statusBadge = (status: LearningDocument["status"]) => {
    if (status === "completed") return <Badge variant="green">Completed</Badge>;
    if (status === "processing") return <Badge variant="blue">Processing</Badge>;
    if (status === "needs_transcription")
      return <Badge variant="amber">Needs Transcription</Badge>;
    return <Badge variant="red">Error</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            My Library
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            All saved transcripts, extracted documents, and voice notes.
          </p>
        </div>
        <Link href="/transcribe">
          <Button size="md">
            <FilePlus2 className="h-4 w-4" />
            New Transcription
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, content, or file type..."
            className="pl-9"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            aria-label="Filter by language"
          >
            <option value="all">All Languages</option>
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Loading library...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800">
              {documents.length === 0
                ? "Your library is empty"
                : "No matching documents found"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {documents.length === 0
                ? "Create your first transcription or upload a PDF/TXT document."
                : "Try clearing your search or language filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Document Title</th>
                  <th className="py-3 px-4">File Type</th>
                  <th className="py-3 px-4">Language</th>
                  <th className="py-3 px-4">Duration / Pages</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((doc) => {
                  const lang = getLanguageMeta(doc.language);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-5 max-w-[240px]">
                        <Link
                          href={`/editor/${doc.id}`}
                          className="font-medium text-slate-900 hover:text-blue-600 truncate block"
                        >
                          {doc.title}
                        </Link>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge variant="neutral">{doc.fileType}</Badge>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        {lang.name}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500 tabular-nums">
                        {doc.pageCount
                          ? `${doc.pageCount} pg${doc.pageCount > 1 ? "s" : ""}`
                          : formatDuration(doc.durationSeconds)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500 tabular-nums">
                        {formatDate(doc.createdAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {statusBadge(doc.status)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link href={`/editor/${doc.id}`} title="Open">
                            <Button variant="outline" size="sm">
                              <ExternalLink className="h-3.5 w-3.5" />
                              Open
                            </Button>
                          </Link>
                          <Link href={`/editor/${doc.id}`} title="Edit">
                            <Button variant="ghost" size="sm" aria-label="Edit">
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopy(doc)}
                            aria-label="Copy transcript"
                            title="Copy"
                          >
                            {copiedId === doc.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => triggerTranscriptDownload(doc, "txt")}
                            aria-label="Download TXT"
                            title="Download TXT"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(doc.id)}
                            disabled={deletingId === doc.id}
                            aria-label="Delete"
                            title="Delete"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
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
