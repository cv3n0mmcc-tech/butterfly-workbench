import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { type CreateFinishedPostInput, getDb } from "@/lib/db";
import type { FinishedPostImage } from "@/lib/types";

function sanitizePatchImages(raw: unknown): FinishedPostImage[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === "string" && item.trim()) {
        return {
          url: item.trim(),
          photoId: null,
          label: "实拍配图",
          isEdited: false,
        };
      }
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const url = typeof rec.url === "string" ? rec.url.trim() : "";
        if (!url) return null;
        return {
          url,
          photoId:
            typeof rec.photoId === "number" && Number.isFinite(rec.photoId)
              ? rec.photoId
              : null,
          label:
            typeof rec.label === "string" && rec.label.trim()
              ? rec.label.trim()
              : "实拍配图",
          isEdited: Boolean(rec.isEdited),
        };
      }
      return null;
    })
    .filter((x): x is FinishedPostImage => Boolean(x))
    .slice(0, 9);
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const post = getDb().getFinishedPost(Number(id));
    if (!post) {
      return NextResponse.json(
        { error: "成品文案不存在", code: "NOT_FOUND" },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: post });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as Partial<CreateFinishedPostInput>;
    const patch: Partial<CreateFinishedPostInput> = {
      ...body,
      images: sanitizePatchImages(body.images),
      tags:
        body.tags !== undefined
          ? body.tags
              .map((t) => String(t).replace(/^#+/, "").trim())
              .filter(Boolean)
              .slice(0, 15)
          : undefined,
    };
    const updated = getDb().updateFinishedPost(Number(id), patch);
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
    getDb().deleteFinishedPost(Number(id));
    return NextResponse.json({ data: { deleted: true } });
  } catch (err) {
    return handleApiError(err);
  }
}
