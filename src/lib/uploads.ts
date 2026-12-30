import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { InlineImageInput } from "./ai";

export class InvalidUploadError extends Error {
  readonly code = "INVALID_UPLOAD";
  constructor(message: string) {
    super(message);
    this.name = "InvalidUploadError";
  }
}

const ALLOWED_MIMES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
};

const EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const SAFE_FILENAME_PATTERN = /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface StoredUpload {
  filename: string;
  url: string;
  mimeType: string;
  size: number;
  base64: string;
}

export function getDefaultUploadDir(): string {
  return path.join(process.cwd(), "data", "uploads");
}

export function saveImageBuffer(opts: {
  buffer: Buffer;
  mimeType: string;
  originalName?: string;
  uploadDir?: string;
}): StoredUpload {
  const normalizedMime = (opts.mimeType || "").toLowerCase().trim();
  const ext = ALLOWED_MIMES[normalizedMime];
  if (!ext) {
    throw new InvalidUploadError(
      "仅支持上传 PNG、JPG 或 WebP 格式的图片截图"
    );
  }
  if (!opts.buffer || opts.buffer.byteLength === 0) {
    throw new InvalidUploadError("上传图片内容为空");
  }
  if (opts.buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new InvalidUploadError("单张截图大小不能超过 10MB");
  }

  const dir = opts.uploadDir || getDefaultUploadDir();
  fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });

  const filename = `${Date.now()}_${crypto.randomUUID().replace(/-/g, "")}${ext}`;
  const fullPath = path.join(/*turbopackIgnore: true*/ dir, filename);
  fs.writeFileSync(/*turbopackIgnore: true*/ fullPath, opts.buffer);

  const canonicalMime = ext === ".jpg" ? "image/jpeg" : normalizedMime;
  return {
    filename,
    url: `/api/uploads/${filename}`,
    mimeType: canonicalMime,
    size: opts.buffer.byteLength,
    base64: opts.buffer.toString("base64"),
  };
}

export function readUploadedImage(
  filename: string,
  uploadDir?: string
): { buffer: Buffer; mimeType: string; base64: string } {
  if (!filename || !SAFE_FILENAME_PATTERN.test(filename)) {
    throw new InvalidUploadError("非法图片文件名");
  }
  const dir = uploadDir || getDefaultUploadDir();
  const resolvedDir = path.resolve(/*turbopackIgnore: true*/ dir);
  const fullPath = path.resolve(/*turbopackIgnore: true*/ dir, filename);

  if (!fullPath.startsWith(`${resolvedDir}${path.sep}`)) {
    throw new InvalidUploadError("非法图片路径访问");
  }
  if (!fs.existsSync(/*turbopackIgnore: true*/ fullPath)) {
    throw new InvalidUploadError("图片不存在或已被移除");
  }

  const ext = path.extname(filename).toLowerCase();
  const mimeType = EXT_TO_MIME[ext] || "image/jpeg";
  const buffer = fs.readFileSync(/*turbopackIgnore: true*/ fullPath);

  return {
    buffer,
    mimeType,
    base64: buffer.toString("base64"),
  };
}

export function resolveImageUrlsToInline(
  imageUrls: string[],
  uploadDir?: string
): InlineImageInput[] {
  const results: InlineImageInput[] = [];
  for (const url of imageUrls) {
    if (!url) continue;
    if (url.startsWith("/api/uploads/")) {
      const filename = url.slice("/api/uploads/".length);
      const loaded = readUploadedImage(filename, uploadDir);
      results.push({ base64: loaded.base64, mimeType: loaded.mimeType });
    } else if (url.startsWith("/images/")) {
      const publicName = path.basename(url);
      if (!SAFE_FILENAME_PATTERN.test(publicName)) continue;
      const publicPath = path.join(
        /*turbopackIgnore: true*/ process.cwd(),
        "public",
        "images",
        publicName
      );
      if (fs.existsSync(/*turbopackIgnore: true*/ publicPath)) {
        const ext = path.extname(publicName).toLowerCase();
        const buffer = fs.readFileSync(/*turbopackIgnore: true*/ publicPath);
        results.push({
          base64: buffer.toString("base64"),
          mimeType: EXT_TO_MIME[ext] || "image/jpeg",
        });
      }
    }
  }
  return results;
}
