import { NextResponse } from "next/server";
import {
  type InlineImageInput,
  getAIEngine,
  resolveAIConfig,
} from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { scanCompliance } from "@/lib/compliance";
import { getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";
import { resolveImageUrlsToInline } from "@/lib/uploads";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      imageUrls?: string[];
      inlineImages?: InlineImageInput[];
      productId?: number | null;
      directionNote?: string;
      autoSaveDraft?: boolean;
    };

    const db = getDb();
    const settings = db.getSettings();
    const config = resolveAIConfig(settings);

    const images: InlineImageInput[] = [
      ...(body.inlineImages || []),
      ...resolveImageUrlsToInline(body.imageUrls || []),
    ];

    if (images.length === 0) {
      throw new ValidationError("请先上传至少 1 张小红书帖子参考截图");
    }

    const products = db.listProducts();
    const product =
      (body.productId
        ? products.find((p) => p.id === Number(body.productId))
        : products.find((p) => p.isDefault) || products[0]) || null;

    const generation = await getAIEngine().generateFromScreenshots({
      images,
      product,
      persona: settings.accountPersona,
      directionNote: body.directionNote,
      config,
    });

    const selectedTitle = generation.titles[0] || "蝴蝶标本种草笔记";
    const compliance = scanCompliance(
      `${selectedTitle}\n${generation.body}`,
      product?.complianceNote
    );

    let savedDraft = null;
    if (body.autoSaveDraft) {
      savedDraft = db.createDraft({
        sourceModule: "screenshot",
        productId: product?.id ?? null,
        selectedTitle,
        alternativeTitles: generation.titles.slice(1),
        body: generation.body,
        tags: generation.tags,
        coverSuggestion: generation.coverSuggestion,
        referenceImages: body.imageUrls || [],
        referenceAnalysis: generation.referenceAnalysis,
        status: "draft",
      });
    }

    return NextResponse.json({
      data: {
        generation,
        compliance,
        draft: savedDraft,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
