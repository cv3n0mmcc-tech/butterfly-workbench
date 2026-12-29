import { NextResponse } from "next/server";
import { getAIEngine } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { analyzeManualHotspot } from "@/lib/hotspots";
import { resolveImageUrlsToInline } from "@/lib/uploads";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date") || undefined;
    const industry = searchParams.get("industry") || undefined;
    const search = searchParams.get("search") || undefined;

    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    return NextResponse.json({
      data: {
        items: db.listHotspots({ date, industry, search }),
        todayAutoCount: db.countHotspotsForDate(today),
        dailyLimit: db.getSettings().dailyHotspotLimit,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      title: string;
      summaryOrContent: string;
      originalUrl?: string;
      sourcePlatform?: string;
      industryTag?: string;
      promotedProduct?: string;
      imageUrls?: string[];
    };

    const images = resolveImageUrlsToInline(body.imageUrls || []);
    const created = await analyzeManualHotspot({
      db: getDb(),
      ai: getAIEngine(),
      input: {
        title: body.title,
        summaryOrContent: body.summaryOrContent,
        originalUrl: body.originalUrl,
        sourcePlatform: body.sourcePlatform,
        industryTag: body.industryTag,
        promotedProduct: body.promotedProduct,
        images,
      },
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
