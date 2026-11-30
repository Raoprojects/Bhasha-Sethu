import { NextResponse } from "next/server";
import { getDocument, saveDocument } from "@/lib/storage";
import { translateSegments } from "@/lib/translate";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      documentId?: string;
      targetLanguage?: string;
    };

    if (!body.documentId || !body.targetLanguage || body.targetLanguage === "auto") {
      return NextResponse.json(
        { error: "Please select a document and a target language." },
        { status: 400 }
      );
    }

    const doc = await getDocument(body.documentId);
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const segments =
      doc.segments && doc.segments.length > 0
        ? doc.segments
        : [{ id: "seg-1", start: 0, end: 0, text: doc.fullText }];

    if (!segments.some((s) => s.text.trim())) {
      return NextResponse.json(
        { error: "This document has no text to translate yet." },
        { status: 400 }
      );
    }

    const result = await translateSegments(segments, body.targetLanguage);
    if (!result.ok || !result.segments) {
      return NextResponse.json(
        { error: result.error || "Translation failed." },
        { status: 422 }
      );
    }

    const updated = await saveDocument({
      ...doc,
      language: body.targetLanguage,
      segments: result.segments,
      fullText: result.fullText || doc.fullText,
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json({
      document: updated,
      provider: result.provider,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Translation request failed.",
      },
      { status: 500 }
    );
  }
}
