import { NextResponse } from "next/server";
import { getAIEngine } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { reanalyzeExistingHotspot } from "@/lib/hotspots";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const updated = await reanalyzeExistingHotspot({
      db: getDb(),
      ai: getAIEngine(),
      hotspotId: Number(id),
    });
    return NextResponse.json({ data: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
