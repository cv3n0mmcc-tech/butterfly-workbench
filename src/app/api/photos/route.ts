import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";
import { saveImageBuffer } from "@/lib/uploads";

export async function GET() {
  try {
    return NextResponse.json({ data: getDb().listPhotos() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const db = getDb();
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawFiles = [
        ...formData.getAll("files"),
        ...formData.getAll("file"),
      ].filter((item): item is File => item instanceof File);

      if (rawFiles.length === 0) {
        throw new ValidationError("请选择至少 1 张您拍摄的蝴蝶标本配图");
      }
      if (rawFiles.length > 8) {
        throw new ValidationError("单次最多上传 8 张实拍配图");
      }

      const created = [];
      for (const file of rawFiles) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const stored = saveImageBuffer({
          buffer,
          mimeType: file.type,
          originalName: file.name,
        });
        const cleanTitle =
          file.name.replace(/\.[^.]+$/, "").trim() || "我的蝴蝶标本实拍";
        const photo = db.createPhoto({
          title: cleanTitle,
          originalUrl: stored.url,
          mimeType: stored.mimeType,
          notes: "",
        });
        created.push(photo);
      }

      return NextResponse.json(
        { data: { created, photos: db.listPhotos() } },
        { status: 201 }
      );
    }

    const body = (await req.json()) as {
      title?: string;
      originalUrl?: string;
      mimeType?: string;
      notes?: string;
    };
    if (!body.originalUrl?.trim()) {
      throw new ValidationError("缺少图片地址");
    }

    const photo = db.createPhoto({
      title: body.title?.trim() || "我的蝴蝶标本实拍",
      originalUrl: body.originalUrl.trim(),
      mimeType: body.mimeType || "image/jpeg",
      notes: body.notes || "",
    });
    return NextResponse.json(
      { data: { created: [photo], photos: db.listPhotos() } },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
