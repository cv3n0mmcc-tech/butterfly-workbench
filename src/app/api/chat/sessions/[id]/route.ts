import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";
import type { StructuredPostDraft } from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = getDb().getChatSession(Number(id));
    if (!session) {
      throw new ValidationError(`对话 #${id} 不存在`);
    }
    return NextResponse.json({ data: session });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      title?: string;
      linkedProductId?: number | null;
      linkedHotspotId?: number | null;
      currentPost?: StructuredPostDraft | null;
    };
    const updated = getDb().updateChatSessionMeta(Number(id), body);
    return NextResponse.json({ data: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    getDb().deleteChatSession(Number(id));
    return NextResponse.json({ data: { deleted: true } });
  } catch (err) {
    return handleApiError(err);
  }
}
