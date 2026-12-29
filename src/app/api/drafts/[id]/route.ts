import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { type CreateDraftInput, getDb } from "@/lib/db";

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as Partial<CreateDraftInput>;
    const updated = getDb().updateDraft(Number(id), body);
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
    getDb().deleteDraft(Number(id));
    return NextResponse.json({ data: { deleted: true } });
  } catch (err) {
    return handleApiError(err);
  }
}
