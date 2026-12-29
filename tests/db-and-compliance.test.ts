import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createWorkbenchDb } from "@/lib/db";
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
  it("seeds default Gemini settings, butterfly specimen products, a/b/c questions, and showcase hotspots", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    const settings = db.getSettings();
    expect(settings.aiProvider).toBe("gemini");
    expect(settings.geminiVisionModel).toBe("gemini-helium");
    expect(settings.geminiTextModel).toBe("gemini-helium");
    expect(settings.dailyHotspotLimit).toBe(5);

    const products = db.listProducts();
    expect(products.length).toBeGreaterThanOrEqual(3);
    expect(products.some((p) => p.name.includes("蓝闪蝶"))).toBe(true);
    expect(products.every((p) => p.complianceNote.includes("人工繁育"))).toBe(true);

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

    // Review Focus #1: Updating dailyHotspotLimit while passing masked key must NOT overwrite real secret
    db.updateSettings({
      dailyHotspotLimit: 8,
      geminiApiKey: pub.geminiApiKeyMasked,
    });

    const after = db.getSettings();
    expect(after.dailyHotspotLimit).toBe(8);
    expect(after.geminiApiKey).toBe("AIzaSyTestSecretKey12345");

    // Explicit empty string clears the key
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

  it("supports products, drafts, and chat session persistence", () => {
    const db = createWorkbenchDb(makeTempDbPath());

    const prod = db.createProduct({
      name: "光明女神闪蝶高定礼盒",
      categoryTag: "高定礼赠",
      priceRange: "520-880元",
      coreSellingPoints: "双面高透防紫外线玻璃、博物馆级无酸卡纸",
      targetAudience: "纪念日情侣、艺术收藏爱好者",
      complianceNote: "秘鲁合法人工繁育农场进口，非国家保护野生动物",
      isDefault: true,
    });
    expect(prod.isDefault).toBe(true);

    const draft = db.createDraft({
      sourceModule: "screenshot",
      productId: prod.id,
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
      linkedProductId: prod.id,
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
