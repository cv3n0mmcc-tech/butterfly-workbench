import { NextResponse } from "next/server";
import { getAIEngine, resolveAIConfig } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";
import type { ScreenshotHookBreakdown } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      currentTitle?: string;
      instruction?: string;
      hookBreakdown?: ScreenshotHookBreakdown | null;
      bodyContext?: string;
    };

    const currentTitle = (body.currentTitle || "").trim();
    const instruction = (body.instruction || "").trim();
    if (!currentTitle) {
      throw new ValidationError("请先选定或输入待修改的标题");
    }
    if (!instruction) {
      throw new ValidationError("请输入您想如何让 AI 优化标题的要求");
    }

    const db = getDb();
    const settings = db.getSettings();
    const config = resolveAIConfig(settings);

    const refined = await getAIEngine().refineTitleWithAI({
      currentTitle,
      instruction,
      hookBreakdown: body.hookBreakdown,
      bodyContext: body.bodyContext,
      agent: settings.agentDefinition,
      config,
    });

    return NextResponse.json({ data: refined });
  } catch (err) {
    return handleApiError(err);
  }
}
