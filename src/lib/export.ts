import type { LearningDocument } from "./types";
import { formatSrtTime, formatVttTime } from "./utils";

export type ExportFormat = "txt" | "srt" | "vtt";

export function buildTranscriptExport(
  doc: LearningDocument,
  format: ExportFormat
): string {
  const segments =
    doc.segments && doc.segments.length > 0
      ? doc.segments
      : [
          {
            id: "seg-1",
            start: 0,
            end: Math.max(5, doc.durationSeconds || 5),
            text: doc.fullText,
          },
        ];

  if (format === "txt") {
    return doc.fullText || segments.map((s) => s.text).join("\n\n");
  }

  if (format === "srt") {
    return segments
      .map((seg, i) => {
        const start = formatSrtTime(seg.start);
        const end = formatSrtTime(seg.end > seg.start ? seg.end : seg.start + 4);
        const prefix = seg.speaker ? `${seg.speaker}: ` : "";
        return `${i + 1}\n${start} --> ${end}\n${prefix}${seg.text}\n`;
      })
      .join("\n");
  }

  // VTT
  const body = segments
    .map((seg) => {
      const start = formatVttTime(seg.start);
      const end = formatVttTime(seg.end > seg.start ? seg.end : seg.start + 4);
      const prefix = seg.speaker ? `<v ${seg.speaker}>` : "";
      return `${start} --> ${end}\n${prefix}${seg.text}\n`;
    })
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

export function triggerTranscriptDownload(
  doc: LearningDocument,
  format: ExportFormat
) {
  const content = buildTranscriptExport(doc, format);
  const mime =
    format === "vtt"
      ? "text/vtt;charset=utf-8"
      : "text/plain;charset=utf-8";
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeTitle = doc.title.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 60) || "transcript";
  a.href = url;
  a.download = `${safeTitle}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
