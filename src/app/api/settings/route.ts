import { NextResponse } from "next/server";
import { getIntegrationStatus, getSettings, saveSettings } from "@/lib/storage";
import type { AppSettings } from "@/lib/types";

export async function GET() {
  const [settings, integrations] = await Promise.all([
    getSettings(),
    Promise.resolve(getIntegrationStatus()),
  ]);
  return NextResponse.json({ settings, integrations });
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as Partial<AppSettings>;
    const updated = await saveSettings(body);
    return NextResponse.json({ settings: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save settings.",
      },
      { status: 500 }
    );
  }
}
