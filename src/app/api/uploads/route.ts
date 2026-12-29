import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { InvalidUploadError, saveImageBuffer } from "@/lib/uploads";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const entries = formData.getAll("files");
    if (entries.length === 0) {
      throw new InvalidUploadError("请选择至少 1 张截图文件");
    }
    if (entries.length > 6) {
      throw new InvalidUploadError("单次最多支持上传 6 张参考截图");
    }

    const uploaded = [];
    for (const entry of entries) {
      if (!(entry instanceof File)) continue;
      const arrayBuffer = await entry.arrayBuffer();
      const saved = saveImageBuffer({
        buffer: Buffer.from(arrayBuffer),
        mimeType: entry.type,
        originalName: entry.name,
      });
      uploaded.push({
        filename: saved.filename,
        url: saved.url,
        mimeType: saved.mimeType,
        size: saved.size,
      });
    }

    if (uploaded.length === 0) {
      throw new InvalidUploadError("未读取到有效图片文件");
    }

    return NextResponse.json({ data: { files: uploaded } }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
