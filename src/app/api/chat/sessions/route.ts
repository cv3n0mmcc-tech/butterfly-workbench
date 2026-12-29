import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import type { StructuredPostDraft } from "@/lib/types";

export async function GET() {
  try {
    return NextResponse.json({ data: getDb().listChatSessions() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = ((await req.json().catch(() => ({}))) || {}) as {
      title?: string;
      linkedProductId?: number | null;
      linkedHotspotId?: number | null;
      currentPost?: StructuredPostDraft | null;
    };
    const created = getDb().createChatSession(body);
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
