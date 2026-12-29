import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { readUploadedImage } from "@/lib/uploads";

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    const loaded = readUploadedImage(filename);
    return new NextResponse(new Uint8Array(loaded.buffer), {
      status: 200,
      headers: {
        "Content-Type": loaded.mimeType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
