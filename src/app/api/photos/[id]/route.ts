import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const photo = getDb().getPhoto(Number(id));
    if (!photo) {
      throw new ValidationError(`配图 #${id} 不存在`);
    }
    return NextResponse.json({ data: photo });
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
      currentUrl?: string;
      notes?: string;
    };
    const updated = getDb().updatePhoto(Number(id), body);
    return NextResponse.json({ data: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const photoId = Number(id);
    const { searchParams } = new URL(req.url);
    const editIdParam = searchParams.get("editId");

    if (editIdParam) {
      const updated = getDb().deletePhotoEdit(photoId, Number(editIdParam));
      return NextResponse.json({ data: { photo: updated } });
    }

    getDb().deletePhoto(photoId);
    return NextResponse.json({ data: { deleted: true } });
  } catch (err) {
    return handleApiError(err);
  }
}
