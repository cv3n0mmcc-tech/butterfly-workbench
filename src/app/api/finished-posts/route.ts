import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { type CreateFinishedPostInput, getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";
import type { FinishedPostImage, FinishedPostStatus } from "@/lib/types";

function sanitizeImages(raw: unknown): FinishedPostImage[] {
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

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const publishStatus = (searchParams.get("publishStatus") || undefined) as
      | FinishedPostStatus
      | undefined;
    const search = searchParams.get("search") || undefined;

    return NextResponse.json({
      data: getDb().listFinishedPosts({ publishStatus, search }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateFinishedPostInput;
    if (!body.title?.trim() && !body.body?.trim()) {
      throw new ValidationError("成品文案的标题和正文不能同时为空");
    }

    const images = sanitizeImages(body.images);
    const tags = Array.isArray(body.tags)
      ? body.tags
          .map((t) => String(t).replace(/^#+/, "").trim())
          .filter(Boolean)
          .slice(0, 15)
      : [];

    const created = getDb().createFinishedPost({
      sourceModule: body.sourceModule || "manual",
      sourceDraftId: body.sourceDraftId ?? null,
      title: body.title?.trim() || "未命名小红书成品文案",
      body: body.body || "",
      tags,
      images,
      publishStatus: body.publishStatus === "published" ? "published" : "ready",
      notes: body.notes?.trim() || "",
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
