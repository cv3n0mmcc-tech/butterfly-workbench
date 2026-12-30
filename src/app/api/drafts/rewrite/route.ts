import { NextResponse } from "next/server";
import { getAIEngine, resolveAIConfig } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { scanCompliance } from "@/lib/compliance";
import { getDb } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      draftTitle: string;
      draftBody: string;
      selectedText?: string;
      action:
        | "more_natural"
        | "shorten"
        | "gift_angle"
        | "regenerate_titles"
        | "fix_compliance";
    };

    const db = getDb();
    const settings = db.getSettings();
    const config = resolveAIConfig(settings);

    const result = await getAIEngine().rewriteDraft({
      draftTitle: body.draftTitle || "",
      draftBody: body.draftBody || "",
      selectedText: body.selectedText,
      action: body.action,
      agent: settings.agentDefinition,
      config,
    });

    const nextBody = body.selectedText?.trim()
      ? body.draftBody.replace(body.selectedText, result.rewrittenText)
      : result.rewrittenText || body.draftBody;

    const compliance = scanCompliance(`${body.draftTitle}\n${nextBody}`);

    return NextResponse.json({
      data: {
        titles: result.titles,
        rewrittenText: result.rewrittenText,
        nextBody,
        compliance,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
