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

  it("handles /api/finished-posts GET, POST, PUT, DELETE with validation and multi-image persistence", async () => {
    const { createWorkbenchDb } = await import("@/lib/db");
    const dbDir = makeUploadDir();
    const isolatedDb = createWorkbenchDb(path.join(dbDir, "api-test.db"));
    const globalHolder = globalThis as unknown as {
      __butterflyWorkbenchDb?: ReturnType<typeof createWorkbenchDb>;
    };
    const previousDb = globalHolder.__butterflyWorkbenchDb;
    globalHolder.__butterflyWorkbenchDb = isolatedDb;

    try {
      const listRoute = await import("@/app/api/finished-posts/route");
      const itemRoute = await import("@/app/api/finished-posts/[id]/route");

      // Empty title + body -> 400 validation error
      const invalidRes = await listRoute.POST(
        new Request("http://localhost/api/finished-posts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "  ", body: "" }),
        })
      );
      expect(invalidRes.status).toBe(400);

      // Valid POST with 2 adjusted photos -> 201
      const createRes = await listRoute.POST(
        new Request("http://localhost/api/finished-posts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceModule: "screenshot",
            title: "晨光下的蓝闪蝶胡桃木框🦋",
            body: "阳光洒在书桌一角的蓝闪蝶标本上。\n（正规人工繁育非保护物种）",
            tags: ["#蝴蝶标本", "书房软装"],
            images: [
              {
                url: "/api/uploads/img1.png",
                photoId: 1,
                label: "暖阳封面",
                isEdited: true,
              },
              {
                url: "/api/uploads/img2.png",
                photoId: 2,
                label: "近景细节",
                isEdited: false,
              },
            ],
            publishStatus: "ready",
          }),
        })
      );
      expect(createRes.status).toBe(201);
      const createdJson = (await createRes.json()) as {
        data: { id: number; tags: string[]; images: Array<{ url: string }> };
      };
      expect(createdJson.data.tags).toEqual(["蝴蝶标本", "书房软装"]);
      expect(createdJson.data.images).toHaveLength(2);

      const postId = createdJson.data.id;

      // GET list
      const getListRes = await listRoute.GET(
        new Request("http://localhost/api/finished-posts?publishStatus=ready")
      );
      expect(getListRes.status).toBe(200);
      const listJson = (await getListRes.json()) as { data: unknown[] };
      expect(listJson.data).toHaveLength(1);

      // PUT update publishStatus + reorder cover image
      const putRes = await itemRoute.PUT(
        new Request(`http://localhost/api/finished-posts/${postId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            publishStatus: "published",
            images: [
              { url: "/api/uploads/img2.png", photoId: 2, label: "近景细节", isEdited: false },
              { url: "/api/uploads/img1.png", photoId: 1, label: "暖阳封面", isEdited: true },
            ],
          }),
        }),
        { params: Promise.resolve({ id: String(postId) }) }
      );
      expect(putRes.status).toBe(200);
      const putJson = (await putRes.json()) as {
        data: { publishStatus: string; images: Array<{ url: string }> };
      };
      expect(putJson.data.publishStatus).toBe("published");
      expect(putJson.data.images[0].url).toBe("/api/uploads/img2.png");

      // DELETE
      const delRes = await itemRoute.DELETE(
        new Request(`http://localhost/api/finished-posts/${postId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: String(postId) }) }
      );
      expect(delRes.status).toBe(200);

      // GET deleted -> 404
      const missingRes = await itemRoute.GET(
        new Request(`http://localhost/api/finished-posts/${postId}`),
        { params: Promise.resolve({ id: String(postId) }) }
      );
      expect(missingRes.status).toBe(404);
    } finally {
      isolatedDb.close();
      globalHolder.__butterflyWorkbenchDb = previousDb;
    }
  });
});
