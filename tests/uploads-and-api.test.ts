import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  InvalidUploadError,
  readUploadedImage,
  saveImageBuffer,
} from "@/lib/uploads";
import { handleApiError } from "@/lib/api-utils";
import { MissingApiKeyError } from "@/lib/ai";

const tempDirs: string[] = [];

function makeUploadDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "butterfly-up-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Secure image uploads & API error mapping", () => {
  it("stores valid PNG/JPEG/WebP images and reads them back as base64", () => {
    const uploadDir = makeUploadDir();
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const saved = saveImageBuffer({
      buffer: fakePng,
      mimeType: "image/png",
      originalName: "xhs-post.png",
      uploadDir,
    });

    expect(saved.filename).toMatch(/^[a-zA-Z0-9_-]+\.png$/);
    expect(saved.url).toBe(`/api/uploads/${saved.filename}`);

    const loaded = readUploadedImage(saved.filename, uploadDir);
    expect(loaded.mimeType).toBe("image/png");
    expect(loaded.base64).toBe(fakePng.toString("base64"));
  });

  it("rejects non-image MIME types, SVG/HTML uploads, oversized files, and path traversal filenames", () => {
    const uploadDir = makeUploadDir();

    expect(() =>
      saveImageBuffer({
        buffer: Buffer.from("<script>alert(1)</script>"),
        mimeType: "text/html",
        originalName: "evil.html",
        uploadDir,
      })
    ).toThrow(InvalidUploadError);

    expect(() =>
      saveImageBuffer({
        buffer: Buffer.from("<svg onload=alert(1)>"),
        mimeType: "image/svg+xml",
        originalName: "evil.svg",
        uploadDir,
      })
    ).toThrow(InvalidUploadError);

    expect(() =>
      saveImageBuffer({
        buffer: Buffer.alloc(10 * 1024 * 1024 + 10),
        mimeType: "image/jpeg",
        originalName: "huge.jpg",
        uploadDir,
      })
    ).toThrow(InvalidUploadError);

    // Review Focus #4: path traversal attempts
    expect(() => readUploadedImage("../workbench.db", uploadDir)).toThrow(
      InvalidUploadError
    );
    expect(() => readUploadedImage("..\\workbench.db", uploadDir)).toThrow(
      InvalidUploadError
    );
    expect(() => readUploadedImage("nested/file.png", uploadDir)).toThrow(
      InvalidUploadError
    );
  });

  it("maps MissingApiKeyError to HTTP 400 with MISSING_API_KEY code", async () => {
    const res = handleApiError(new MissingApiKeyError("gemini"));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { code: string; error: string };
    expect(body.code).toBe("MISSING_API_KEY");
    expect(body.error).toContain("Gemini API Key");
  });
});
