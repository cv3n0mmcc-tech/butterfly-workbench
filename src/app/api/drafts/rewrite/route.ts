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
      productId?: number | null;
    };

    const db = getDb();
    const settings = db.getSettings();
    const config = resolveAIConfig(settings);
    const products = db.listProducts();
    const product =
      (body.productId
        ? products.find((p) => p.id === Number(body.productId))
        : products.find((p) => p.isDefault) || products[0]) || null;

    const result = await getAIEngine().rewriteDraft({
      draftTitle: body.draftTitle || "",
      draftBody: body.draftBody || "",
      selectedText: body.selectedText,
      action: body.action,
      product,
      persona: settings.accountPersona,
      config,
    });

    const nextBody = body.selectedText?.trim()
      ? body.draftBody.replace(body.selectedText, result.rewrittenText)
      : result.rewrittenText || body.draftBody;

    const compliance = scanCompliance(
      `${body.draftTitle}\n${nextBody}`,
      product?.complianceNote
    );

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
