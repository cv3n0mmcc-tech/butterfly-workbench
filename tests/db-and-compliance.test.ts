import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_AGENT_DEFINITION, createWorkbenchDb } from "@/lib/db";
import { scanCompliance } from "@/lib/compliance";

const tempDirs: string[] = [];

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "butterfly-wb-test-"));
  tempDirs.push(dir);
  return path.join(dir, "workbench.db");
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("WorkbenchDb SQLite repository & seeding", () => {
  it("seeds default Gemini & image models, Butterfly Specimen Content Creation Agent, empty starter photo gallery, a/b/c questions, and showcase hotspots", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    const settings = db.getSettings();
    expect(settings.aiProvider).toBe("gemini");
    expect(settings.geminiVisionModel).toBe("gemini-helium");
    expect(settings.geminiTextModel).toBe("gemini-helium");
    expect(settings.geminiImageModel).toBe("gemini-nano-banana-2.1");
    expect(settings.dailyHotspotLimit).toBe(5);
    expect(settings.agentDefinition.name).toContain("蝴蝶标本");
    expect(settings.agentDefinition.roleDefinition).toContain("内容创作");
    expect(settings.agentDefinition.complianceGuardrails).toContain("人工繁育");

    const photos = db.listPhotos();
    expect(photos).toHaveLength(0);

    const questions = db.listQuestions();
    expect(questions).toHaveLength(3);
    expect(questions[0].labelCode).toBe("a");
    expect(questions[0].questionText).toContain("用户为什么想点进来");
    expect(questions[1].labelCode).toBe("b");
    expect(questions[1].questionText).toContain("用户为什么能看完");
    expect(questions[2].labelCode).toBe("c");
    expect(questions[2].questionText).toContain("用户为什么想买");

    const hotspots = db.listHotspots();
    expect(hotspots.length).toBeGreaterThanOrEqual(2);
    expect(hotspots[0].answers.length).toBe(3);
    expect(hotspots[0].answers[2].labelCode).toBe("c");
    expect(hotspots[0].answers[2].questionText).toContain("用户为什么想买");

    // Seeded showcase hotspots use yesterday's date so today's auto-fetch quota starts clean at 0
    const today = new Date().toISOString().slice(0, 10);
    expect(db.countHotspotsForDate(today)).toBe(0);

    db.close();
  });

  it("persists and resets Butterfly Specimen Agent definition cleanly", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    db.updateSettings({
      agentDefinition: {
        ...DEFAULT_AGENT_DEFINITION,
        name: "森屿蝶影创作 Agent",
        customInstructions: "主推大蓝闪蝶与光明女神闪蝶礼盒",
      },
    });

    const updated = db.getPublicSettings();
    expect(updated.agentDefinition.name).toBe("森屿蝶影创作 Agent");
    expect(updated.agentDefinition.customInstructions).toContain("光明女神闪蝶");

    db.resetAgentDefinition();
    const afterReset = db.getPublicSettings();
    expect(afterReset.agentDefinition.name).toBe(DEFAULT_AGENT_DEFINITION.name);

    db.close();
  });

  it("manages uploaded post photos, AI adjustment version history, rollback, and deletion", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    const created = db.createPhoto({
      title: "我拍的大蓝闪蝶书桌原图",
      originalUrl: "/api/uploads/raw_01.jpg",
      mimeType: "image/jpeg",
    });
    expect(created.currentUrl).toBe("/api/uploads/raw_01.jpg");
    expect(created.edits).toHaveLength(0);

    const afterEdit1 = db.addPhotoEdit({
      photoId: created.id,
      instruction: "把背景换成暖阳胡桃木书桌并去玻璃反光",
      sourceUrl: "/api/uploads/raw_01.jpg",
      resultUrl: "/api/uploads/edit_01.png",
      modelUsed: "gemini-nano-banana-2.1",
      aspectRatio: "3:4",
      aiNote: "已优化侧逆光与背景简洁度",
    });
    expect(afterEdit1.currentUrl).toBe("/api/uploads/edit_01.png");
    expect(afterEdit1.edits).toHaveLength(1);

    const afterEdit2 = db.addPhotoEdit({
      photoId: created.id,
      instruction: "增强蝶翼钴蓝色金属折射",
      sourceUrl: "/api/uploads/edit_01.png",
      resultUrl: "/api/uploads/edit_02.png",
      modelUsed: "gemini-nano-banana-2.1",
      aspectRatio: "3:4",
    });
    expect(afterEdit2.currentUrl).toBe("/api/uploads/edit_02.png");
    expect(afterEdit2.edits).toHaveLength(2);

    // Deleting the active latest edit falls back currentUrl to the previous edit
    const afterDelEdit2 = db.deletePhotoEdit(created.id, afterEdit2.edits[1].id);
    expect(afterDelEdit2.edits).toHaveLength(1);
    expect(afterDelEdit2.currentUrl).toBe("/api/uploads/edit_01.png");

    // Rename & switch back to original
    const renamed = db.updatePhoto(created.id, {
      title: "大蓝闪蝶定稿封面",
      currentUrl: created.originalUrl,
    });
    expect(renamed.title).toBe("大蓝闪蝶定稿封面");
    expect(renamed.currentUrl).toBe("/api/uploads/raw_01.jpg");

    db.deletePhoto(created.id);
    expect(db.getPhoto(created.id)).toBeNull();

    db.close();
  });

  it("masks API keys in public settings and preserves stored secrets when masked value is echoed back", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    db.updateSettings({
      geminiApiKey: "AIzaSyTestSecretKey12345",
      openaiApiKey: "sk-proj-OpenAISecret9876",
    });

    const pub = db.getPublicSettings();
    expect(pub.geminiApiKeyMasked).toBe("AIza••••2345");
    expect(pub.openaiApiKeyMasked).toBe("sk-p••••9876");
    expect(pub.hasGeminiKey).toBe(true);
    expect(pub.hasOpenaiKey).toBe(true);
    expect(JSON.stringify(pub)).not.toContain("AIzaSyTestSecretKey12345");

    db.updateSettings({
      dailyHotspotLimit: 8,
      geminiApiKey: pub.geminiApiKeyMasked,
    });

    const after = db.getSettings();
    expect(after.dailyHotspotLimit).toBe(8);
    expect(after.geminiApiKey).toBe("AIzaSyTestSecretKey12345");

    db.updateSettings({ geminiApiKey: "" });
    expect(db.getSettings().geminiApiKey).toBe("");

    db.close();
  });

  it("supports full CRUD, keyword search, enable toggle, reorder, and reset on custom analysis questions", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    const created = db.createQuestion({
      questionText: "评论区用户最顾虑的痛点是什么？",
      promptHint: "关注价格、易碎、真假顾虑",
    });
    expect(created.labelCode).toBe("d");
    expect(created.isEnabled).toBe(true);

    const searched = db.listQuestions("评论区");
    expect(searched).toHaveLength(1);
    expect(searched[0].id).toBe(created.id);
    expect(db.listQuestions("顾虑")).toHaveLength(2);

    const updated = db.updateQuestion(created.id, {
      questionText: "评论区最核心的下单阻力是什么？",
      isEnabled: false,
    });
    expect(updated.questionText).toBe("评论区最核心的下单阻力是什么？");
    expect(updated.isEnabled).toBe(false);

    const allBeforeOrder = db.listQuestions();
    const reversedIds = [...allBeforeOrder].reverse().map((q) => q.id);
    const reordered = db.reorderQuestions(reversedIds);
    expect(reordered[0].id).toBe(created.id);
    expect(reordered[0].labelCode).toBe("a");

    db.deleteQuestion(created.id);
    expect(db.listQuestions()).toHaveLength(3);

    const reset = db.resetDefaultQuestions();
    expect(reset).toHaveLength(3);
    expect(reset[0].questionText).toContain("点进来");

    db.close();
  });

  it("supports drafts and chat session persistence without product dependency", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    const draft = db.createDraft({
      sourceModule: "screenshot",
      selectedTitle: "把一整片热带雨林的蓝，装进书房角落🦋",
      alternativeTitles: ["收到这份生日礼物，朋友问了我十次链接", "不凋谢的自然艺术品"],
      body: "阳光斜照进书桌的时候，闪蝶翅膀的金属蓝真的会呼吸。\n（人工繁育非保护物种）",
      tags: ["蝴蝶标本", "书房软装", "小众生日礼物"],
      coverSuggestion: "侧逆光45度拍摄标本框木纹与蝶翼折射",
      status: "draft",
    });
    expect(draft.id).toBeGreaterThan(0);

    const updatedDraft = db.updateDraft(draft.id, { status: "ready" });
    expect(updatedDraft.status).toBe("ready");

    const session = db.createChatSession({
      title: "七夕礼物构思",
    });
    db.appendChatMessage({
      sessionId: session.id,
      role: "user",
      content: "想写一篇七夕送男友书房摆件的蝴蝶标本帖",
    });
    db.updateChatSessionPost(session.id, {
      title: "七夕不送鲜花，送他一只永不褪色的蓝闪蝶",
      altTitles: ["男友书桌最吸睛的一角"],
      body: "鲜花七天会枯萎，但标本框里的闪蝶能陪他很多年。",
      tags: ["七夕礼物", "蝴蝶标本"],
    });

    const loadedSession = db.getChatSession(session.id);
    expect(loadedSession?.messages).toHaveLength(1);
    expect(loadedSession?.currentPost?.title).toContain("蓝闪蝶");

    db.close();
  });

  it("assembles, queries, updates, reorders images, and deletes finished Xiaohongshu posts cleanly", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    expect(db.listFinishedPosts()).toHaveLength(0);

    const created = db.createFinishedPost({
      sourceModule: "screenshot",
      title: "把清晨百叶窗下的蓝闪蝶，装进书桌一角🦋",
      body: "阳光打在黑胡桃木框和蓝闪蝶翅膀上的那一刻，真的像把一小片海洋留在了房间里。\n\n🦋 标本源自正规人工繁育农场，非国家保护野生动物。",
      tags: ["蝴蝶标本", "书房软装", "家居美学"],
      images: [
        {
          url: "/api/uploads/photo_edited_1.png",
          photoId: 1,
          label: "暖阳胡桃木书桌封面",
          isEdited: true,
        },
        {
          url: "/api/uploads/photo_raw_2.jpg",
          photoId: 2,
          label: "蝶翼细节近景",
          isEdited: false,
        },
      ],
      publishStatus: "ready",
    });

    expect(created.id).toBeGreaterThan(0);
    expect(created.images).toHaveLength(2);
    expect(created.images[0].isEdited).toBe(true);
    expect(created.publishStatus).toBe("ready");

    // Search & status filtering
    expect(db.listFinishedPosts({ search: "蓝闪蝶" })).toHaveLength(1);
    expect(db.listFinishedPosts({ publishStatus: "published" })).toHaveLength(0);

    // Update status, tags, and reorder cover image
    const updated = db.updateFinishedPost(created.id, {
      publishStatus: "published",
      images: [created.images[1], created.images[0]],
      tags: ["蝴蝶标本", "小众送礼"],
    });
    expect(updated.publishStatus).toBe("published");
    expect(updated.images[0].url).toBe("/api/uploads/photo_raw_2.jpg");
    expect(updated.tags).toEqual(["蝴蝶标本", "小众送礼"]);
    expect(db.listFinishedPosts({ publishStatus: "published" })).toHaveLength(1);

    db.deleteFinishedPost(created.id);
    expect(db.getFinishedPost(created.id)).toBeNull();
    expect(db.listFinishedPosts()).toHaveLength(0);

    db.close();
  });
});

describe("Compliance & sensitive word scanner", () => {
  it("flags Xiaohongshu extreme marketing claims, wildlife risk phrases, and missing captive-bred note", () => {
    const report = scanCompliance("全网最低价！100%纯正野生捕捉稀有国家保护蝴蝶标本，第一好看！");
    expect(report.isClean).toBe(false);
    expect(report.findings.some((f) => f.category === "extreme_word" && f.matchedText.includes("全网最低"))).toBe(true);
    expect(report.findings.some((f) => f.category === "extreme_word" && f.matchedText === "100%")).toBe(true);
    expect(report.findings.some((f) => f.category === "wildlife_risk" && f.matchedText.includes("野生捕捉"))).toBe(true);
    expect(report.hasCaptiveBredNote).toBe(false);
  });

  it("does not false-positive on benign everyday words like 最近/最后 and passes clean captive-bred copy", () => {
    const report = scanCompliance(
      "最近把书房最后一块空白墙面填满了🦋 胡桃木框配蓝闪蝶的光泽太治愈了～（正规人工繁育非保护物种，放心欣赏）"
    );
    expect(report.findings.filter((f) => f.severity === "high")).toHaveLength(0);
    expect(report.hasCaptiveBredNote).toBe(true);
    expect(report.isClean).toBe(true);
  });
});
