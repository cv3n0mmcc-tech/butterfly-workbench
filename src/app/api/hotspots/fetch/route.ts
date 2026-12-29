import { NextResponse } from "next/server";
import { getAIEngine } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { runHotspotFetchPipeline } from "@/lib/hotspots";

export async function POST(req: Request) {
  try {
    const body = ((await req.json().catch(() => ({}))) || {}) as {
      forceExtraCount?: number;
    };
    const db = getDb();
    const result = await runHotspotFetchPipeline({
      db,
      ai: getAIEngine(),
      forceExtraCount: body.forceExtraCount,
    });
    const today = new Date().toISOString().slice(0, 10);
    return NextResponse.json({
      data: {
        added: result.added,
        skippedReason: result.skippedReason,
        todayAutoCount: db.countHotspotsForDate(today),
        items: db.listHotspots(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
