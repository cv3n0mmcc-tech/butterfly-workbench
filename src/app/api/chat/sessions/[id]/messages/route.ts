import { NextResponse } from "next/server";
import { getAIEngine, resolveAIConfig } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";
import type { StructuredPostDraft } from "@/lib/types";
import { resolveImageUrlsToInline } from "@/lib/uploads";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const sessionId = Number(id);
    const body = (await req.json()) as {
      content: string;
      imageUrls?: string[];
      linkedProductId?: number | null;
      linkedHotspotId?: number | null;
      currentPost?: StructuredPostDraft | null;
    };

    if (!body.content?.trim()) {
      throw new ValidationError("请输入您的构思想法或修改指令");
    }

    const db = getDb();
    const session = db.getChatSession(sessionId);
    if (!session) {
      throw new ValidationError(`对话 #${sessionId} 不存在`);
    }

    const settings = db.getSettings();
    const config = resolveAIConfig(settings);

    const linkedProductId =
      body.linkedProductId !== undefined
        ? body.linkedProductId
        : session.linkedProductId;
    const linkedHotspotId =
      body.linkedHotspotId !== undefined
        ? body.linkedHotspotId
        : session.linkedHotspotId;
    const currentPost =
      body.currentPost !== undefined ? body.currentPost : session.currentPost;

    const products = db.listProducts();
    const linkedProduct =
      (linkedProductId
        ? products.find((p) => p.id === Number(linkedProductId))
        : products.find((p) => p.isDefault) || products[0]) || null;

    const linkedHotspot = linkedHotspotId
      ? db.getHotspot(Number(linkedHotspotId))
      : null;

    const inlineImages = resolveImageUrlsToInline(body.imageUrls || []);
    const priorMessages = session.messages || [];

    // Record user turn only after config validation succeeds so failed missing-key calls don't pollute history
    db.appendChatMessage({
      sessionId,
      role: "user",
      content: body.content.trim(),
      images: body.imageUrls || [],
    });

    const aiTurn = await getAIEngine().chatInspirationTurn({
      messages: priorMessages,
      userText: body.content.trim(),
      images: inlineImages,
      linkedProduct,
      linkedHotspot,
      currentPost,
      persona: settings.accountPersona,
      config,
    });

    const nextTitle =
      session.title === "新的灵感构思" && priorMessages.length === 0
        ? body.content.trim().slice(0, 22)
        : session.title;

    db.appendChatMessage({
      sessionId,
      role: "assistant",
      content: aiTurn.reply,
      extractedPost: aiTurn.updatedPost,
    });

    const updatedSession = db.updateChatSessionMeta(sessionId, {
      title: nextTitle,
      linkedProductId,
      linkedHotspotId,
      currentPost: aiTurn.updatedPost || currentPost,
    });

    return NextResponse.json({ data: updatedSession });
  } catch (err) {
    return handleApiError(err);
  }
}
