import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { type CreateDraftInput, getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";
import type { DraftSourceModule, DraftStatus } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const status = (searchParams.get("status") || undefined) as
      | DraftStatus
      | undefined;
    const sourceModule = (searchParams.get("sourceModule") || undefined) as
      | DraftSourceModule
      | undefined;
    const search = searchParams.get("search") || undefined;

    return NextResponse.json({
      data: getDb().listDrafts({ status, sourceModule, search }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateDraftInput;
    if (!body.selectedTitle?.trim() && !body.body?.trim()) {
      throw new ValidationError("草稿标题和正文不能同时为空");
    }
    const created = getDb().createDraft({
      ...body,
      sourceModule: body.sourceModule || "manual",
      selectedTitle: body.selectedTitle?.trim() || "未命名蝴蝶标本草稿",
      body: body.body || "",
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
