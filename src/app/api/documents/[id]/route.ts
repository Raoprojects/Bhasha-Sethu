import { NextResponse } from "next/server";
import { deleteDocument, getDocument, saveDocument } from "@/lib/storage";
import type { TranscriptSegment } from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const doc = await getDocument(id);
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  return NextResponse.json({ document: doc });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = await getDocument(id);
  if (!existing) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  try {
    const body = (await req.json()) as {
      title?: string;
      language?: string;
      accent?: string;
      segments?: TranscriptSegment[];
      fullText?: string;
      status?: typeof existing.status;
    };

    const nextSegments = Array.isArray(body.segments)
      ? body.segments
      : existing.segments;
    const nextFullText =
      typeof body.fullText === "string"
        ? body.fullText
        : Array.isArray(body.segments)
        ? body.segments.map((s) => s.text).join("\n")
        : existing.fullText;

    const updated = await saveDocument({
      ...existing,
      title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : existing.title,
      language: typeof body.language === "string" ? body.language : existing.language,
      accent: typeof body.accent === "string" ? body.accent : existing.accent,
      segments: nextSegments,
      fullText: nextFullText,
      status: body.status || (nextFullText.trim() ? "completed" : existing.status),
      errorMessage:
        nextFullText.trim() && existing.status === "needs_transcription"
          ? undefined
          : existing.errorMessage,
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json({ document: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update document." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deleteDocument(id);
  if (!deleted) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
