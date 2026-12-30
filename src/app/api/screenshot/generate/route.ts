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
import type { ScreenshotHookBreakdown } from "@/lib/types";
import { resolveImageUrlsToInline } from "@/lib/uploads";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      stage?: "analyze_and_titles" | "expand_copy" | "full";
      imageUrls?: string[];
      inlineImages?: InlineImageInput[];
      originalTitle?: string;
      selectedTitle?: string;
      hookBreakdown?: ScreenshotHookBreakdown | null;
      referenceAnalysis?: string;
      directionNote?: string;
      autoSaveDraft?: boolean;
    };

    const db = getDb();
    const settings = db.getSettings();
    const config = resolveAIConfig(settings);
    const stage = body.stage || "full";

    const images: InlineImageInput[] = [
      ...(body.inlineImages || []),
      ...resolveImageUrlsToInline(body.imageUrls || []),
    ];

    if (stage === "analyze_and_titles") {
      if (images.length === 0) {
        throw new ValidationError("请先上传至少 1 张平台参考帖截图");
      }
      const result = await getAIEngine().analyzeScreenshotAndImitateTitles({
        images,
        originalTitle: body.originalTitle,
        directionNote: body.directionNote,
        agent: settings.agentDefinition,
        config,
      });
      return NextResponse.json({
        data: {
          stage,
          ...result,
        },
      });
    }

    if (stage === "expand_copy") {
      if (!body.selectedTitle?.trim()) {
        throw new ValidationError("请先选定或填写仿写标题，再扩展正文文案");
      }
      const expansion = await getAIEngine().expandCopyFromTitle({
        selectedTitle: body.selectedTitle.trim(),
        hookBreakdown: body.hookBreakdown,
        referenceAnalysis: body.referenceAnalysis,
        images,
        directionNote: body.directionNote,
        agent: settings.agentDefinition,
        config,
      });
      const compliance = scanCompliance(
        `${body.selectedTitle.trim()}\n${expansion.body}`
      );
      return NextResponse.json({
        data: {
          stage,
          expansion,
          compliance,
        },
      });
    }

    // Default: full 3-stage pipeline (hook breakdown -> imitated titles -> expanded copy)
    if (images.length === 0) {
      throw new ValidationError("请先上传至少 1 张平台参考帖截图");
    }

    const generation = await getAIEngine().generateFromScreenshots({
      images,
      originalTitle: body.originalTitle,
      directionNote: body.directionNote,
      agent: settings.agentDefinition,
      config,
    });

    const selectedTitle = generation.titles[0] || "蝴蝶标本种草笔记";
    const compliance = scanCompliance(`${selectedTitle}\n${generation.body}`);

    let savedDraft = null;
    if (body.autoSaveDraft) {
      savedDraft = db.createDraft({
        sourceModule: "screenshot",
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
        stage,
        generation,
        compliance,
        draft: savedDraft,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
