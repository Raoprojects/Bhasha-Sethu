import { NextResponse } from "next/server";
import { generateGroundedAnswer, type AssistantTurn } from "@/lib/assistant";
import { getDocument, getSettings } from "@/lib/storage";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      documentId?: string;
      question?: string;
      history?: AssistantTurn[];
    };

    if (!body.documentId || !body.question?.trim()) {
      return NextResponse.json(
        { error: "Please select a document and enter a question." },
        { status: 400 }
      );
    }

    const doc = await getDocument(body.documentId);
    if (!doc) {
      return NextResponse.json(
        { error: "Selected learning material was not found." },
        { status: 404 }
      );
    }

    const settings = await getSettings();
    const reply = await generateGroundedAnswer(
      doc,
      body.question.trim(),
      settings.llmProvider,
      Array.isArray(body.history) ? body.history : []
    );

    return NextResponse.json(reply);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Learning Assistant error: ${err.message}`
            : "Learning Assistant failed.",
      },
      { status: 500 }
    );
  }
}
