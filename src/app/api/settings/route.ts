import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import type { AppSettings } from "@/lib/types";

export async function GET() {
  try {
    return NextResponse.json({ data: getDb().getPublicSettings() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as Partial<AppSettings>;
    const db = getDb();
    db.updateSettings(body);
    return NextResponse.json({ data: db.getPublicSettings() });
  } catch (err) {
    return handleApiError(err);
  }
}
