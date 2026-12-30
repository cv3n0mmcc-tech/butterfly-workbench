import { NextResponse } from "next/server";
import { getAIEngine, resolveAIConfig } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";
import type { PhotoAspectRatio } from "@/lib/types";
import { resolveImageUrlsToInline, saveImageBuffer } from "@/lib/uploads";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const photoId = Number(id);
    const body = (await req.json()) as {
      instruction?: string;
      baseSource?: "current" | "original" | string;
      aspectRatio?: PhotoAspectRatio;
    };

    const instruction = (body.instruction || "").trim();
    if (!instruction) {
      throw new ValidationError("请输入您的图片调整要求（如光线、背景、色调或去杂物）");
    }

    const db = getDb();
    const photo = db.getPhoto(photoId);
    if (!photo) {
      throw new ValidationError(`配图 #${photoId} 不存在`);
    }

    const settings = db.getSettings();
    const config = resolveAIConfig(settings);

    const sourceUrl =
      body.baseSource === "original"
        ? photo.originalUrl
        : body.baseSource &&
          body.baseSource !== "current" &&
          (body.baseSource.startsWith("/api/uploads/") ||
            body.baseSource.startsWith("/images/"))
        ? body.baseSource
        : photo.currentUrl;

    const inlineList = resolveImageUrlsToInline([sourceUrl]);
    if (inlineList.length === 0) {
      throw new ValidationError("无法读取源图片文件，请重新上传后再试");
    }

    const aspectRatio: PhotoAspectRatio = body.aspectRatio || "keep";

    const edited = await getAIEngine().editPostImage({
      image: inlineList[0],
      instruction,
      aspectRatio,
      agent: settings.agentDefinition,
      config,
    });

    const saved = saveImageBuffer({
      buffer: Buffer.from(edited.base64, "base64"),
      mimeType: edited.mimeType || "image/png",
      originalName: `edited_${photoId}.png`,
    });

    const updatedPhoto = db.addPhotoEdit({
      photoId,
      instruction,
      sourceUrl,
      resultUrl: saved.url,
      modelUsed: edited.modelUsed,
      aspectRatio,
      aiNote: edited.aiNote,
    });

    return NextResponse.json({
      data: {
        photo: updatedPhoto,
        latestEdit: updatedPhoto.edits[updatedPhoto.edits.length - 1] || null,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
