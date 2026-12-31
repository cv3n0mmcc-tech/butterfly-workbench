import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkbenchDb } from "@/lib/db";
import type { AIEngine } from "@/lib/ai";
import {
  ValidationError,
  collectRawCandidates,
  parseRssItems,
  reanalyzeExistingHotspot,
  runHotspotFetchPipeline,
} from "@/lib/hotspots";

const tempDirs: string[] = [];

function makeTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "butterfly-hs-test-"));
  tempDirs.push(dir);
  const db = createWorkbenchDb(path.join(dir, "workbench.db"));
  db.updateSettings({ geminiApiKey: "test-gemini-key", dailyHotspotLimit: 3 });
  return db;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Cross-industry hotspot collector & anti-entertainment filter", () => {
  it("parses RSS XML with CDATA and filters out entertainment Bilibili partitions", async () => {
    const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel>
        <item>
          <title><![CDATA[把小众木质线香卖爆小红书：拆解百元情绪消费品的场景种草术]]></title>
          <link><![CDATA[https://example.com/incense-case]]></link>
          <description><![CDATA[不谈香料产地参数，改拍雨天书桌点香阅读15秒，转化率翻3倍。]]></description>
        </item>
      </channel></rss>`;

    const parsedRss = parseRssItems(rssXml, "商业种草资讯");
    expect(parsedRss).toHaveLength(1);
    expect(parsedRss[0].title).toContain("木质线香");
    expect(parsedRss[0].originalUrl).toBe("https://example.com/incense-case");

    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("api.bilibili.com")) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              list: [
                {
                  bvid: "BV1goodProduct",
                  tname: "家居房产",
                  title: "改造10㎡出租屋书桌，这个百元胡桃木收纳盒绝了",
                  desc: "实木桌面好物开箱分享",
                  pic: "http://i1.hdslb.com/cover.jpg",
                  stat: { view: 258000, like: 19200, favorite: 8400 },
                },
                {
                  bvid: "BV1mobileGame",
                  tname: "手机游戏",
                  title: "《某手游》新角色动画MV宣传片",
                  desc: "全新版本角色PV",
                  pic: "http://i1.hdslb.com/game.jpg",
                  stat: { view: 990000, like: 80000, favorite: 20000 },
                },
              ],
            },
          }),
          { status: 200 }
        );
      }
      return new Response(rssXml, { status: 200 });
    });

    const candidates = await collectRawCandidates(
      mockFetch as unknown as typeof fetch
    );
    expect(candidates.some((c) => c.title.includes("胡桃木收纳盒"))).toBe(true);
    expect(candidates.some((c) => c.title.includes("木质线香"))).toBe(true);
    // Physical anti-entertainment filter drops mobile games!
    expect(candidates.some((c) => c.title.includes("手游"))).toBe(false);
  });

  it("fetches only remaining daily quota, applies AI product filter, and answers custom questions", async () => {
    const db = makeTempDb();
    // Use a fresh future date with 0 existing hotspots and limit = 2
    db.updateSettings({ dailyHotspotLimit: 2 });
    const targetDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        `<?xml version="1.0" encoding="UTF-8"?><rss><channel>
          <item><title>小众陶瓷花器靠光影短视频月销百万</title><link>https://example.com/vase</link><description>侘寂风桌面花器种草拆解</description></item>
          <item><title>某明星红毯穿搭热议八卦</title><link>https://example.com/gossip</link><description>娱乐八卦新闻</description></item>
          <item><title>永生花玻璃罩礼盒如何占领七夕送礼心智</title><link>https://example.com/flower</link><description>不凋谢浪漫概念礼盒</description></item>
        </channel></rss>`,
        { status: 200 }
      )
    );

    const mockAI: AIEngine = {
      testConnection: vi.fn(),
      analyzeScreenshotAndImitateTitles: vi.fn(),
      expandCopyFromTitle: vi.fn(),
      generateFromScreenshots: vi.fn(),
      refineTitleWithAI: vi.fn(),
      editPostImage: vi.fn(),
      rewriteDraft: vi.fn(),
      filterProductHotspotCandidates: vi.fn().mockResolvedValue([
        {
          index: 0,
          industryTag: "家居器物",
          promotedProduct: "侘寂风陶瓷花器",
          reason: "典型高审美桌面软装卖货案例",
        },
        {
          index: 2,
          industryTag: "浪漫礼赠",
          promotedProduct: "永生花玻璃罩礼盒",
          reason: "长久保存自然礼赠心智与蝴蝶标本高度相通",
        },
      ]),
      analyzeHotspotSellingLogic: vi
        .fn()
        .mockImplementation(
          async ({
            hotspot,
            questions,
          }: {
            hotspot: {
              title: string;
              industryTag?: string;
              promotedProduct?: string;
            };
            questions: Array<{
              id: number;
              labelCode: string;
              questionText: string;
              isEnabled: boolean;
            }>;
          }) => ({
            industryTag: hotspot.industryTag || "家居器物",
            promotedProduct: hotspot.promotedProduct || "热销好物",
            sellingFormula: "氛围反差钩子 + 场景代入 + 礼赠收口",
            answers: questions
              .filter((q) => q.isEnabled)
              .map((q) => ({
                questionId: q.id,
                labelCode: q.labelCode,
                questionText: q.questionText,
                answer: `针对「${hotspot.title}」关于${q.labelCode}的拆解结论`,
              })),
            recommendedCopy: {
              titles: ["迁移生成的蝴蝶标本文案标题🦋"],
              body: "迁移生成的正文（正规人工繁育非保护物种）",
              tags: ["蝴蝶标本"],
              migrationNote: "复用器物光影与礼赠逻辑",
            },
          })
        ),
      chatInspirationTurn: vi.fn(),
    };

    const result = await runHotspotFetchPipeline({
      db,
      ai: mockAI,
      fetchFn: mockFetch as unknown as typeof fetch,
      targetDate,
    });

    expect(result.added).toHaveLength(2);
    expect(result.added[0].answers).toHaveLength(3);
    expect(db.countHotspotsForDate(targetDate)).toBe(2);

    // Calling again on same date when quota is already reached adds 0
    const secondRun = await runHotspotFetchPipeline({
      db,
      ai: mockAI,
      fetchFn: mockFetch as unknown as typeof fetch,
      targetDate,
    });
    expect(secondRun.added).toHaveLength(0);
    expect(secondRun.skippedReason).toContain("已达");

    db.close();
  });

  it("throws ValidationError when all custom questions are disabled and re-analyzes when a new question is added", async () => {
    const db = makeTempDb();
    const existing = db.listHotspots()[0];

    const mockAI: AIEngine = {
      testConnection: vi.fn(),
      analyzeScreenshotAndImitateTitles: vi.fn(),
      expandCopyFromTitle: vi.fn(),
      generateFromScreenshots: vi.fn(),
      refineTitleWithAI: vi.fn(),
      editPostImage: vi.fn(),
      rewriteDraft: vi.fn(),
      filterProductHotspotCandidates: vi.fn(),
      analyzeHotspotSellingLogic: vi
        .fn()
        .mockImplementation(
          async ({
            questions,
          }: {
            questions: Array<{
              id: number;
              labelCode: string;
              questionText: string;
              isEnabled: boolean;
            }>;
          }) => ({
            industryTag: "香薰家居礼盒",
            promotedProduct: "晶石扩香",
            sellingFormula: "更新后的四问推销公式",
            answers: questions
              .filter((q) => q.isEnabled)
              .map((q) => ({
                questionId: q.id,
                labelCode: q.labelCode,
                questionText: q.questionText,
                answer: `最新回答：${q.questionText}`,
              })),
            recommendedCopy: {
              titles: ["重拆后的蝴蝶标本新标题"],
              body: "重拆后的正文（人工繁育非保护物种）",
              tags: ["蝴蝶标本"],
              migrationNote: "按4个问题重拆迁移",
            },
          })
        ),
      chatInspirationTurn: vi.fn(),
    };

    // Add a 4th question and re-analyze
    db.createQuestion({ questionText: "评论区是如何做信任背书的？" });
    const reanalyzed = await reanalyzeExistingHotspot({
      db,
      ai: mockAI,
      hotspotId: existing.id,
    });
    expect(reanalyzed.answers).toHaveLength(4);
    expect(reanalyzed.answers[3].labelCode).toBe("d");

    // Review Focus #3: Disable all questions -> must reject with clear ValidationError
    for (const q of db.listQuestions()) {
      db.updateQuestion(q.id, { isEnabled: false });
    }
    await expect(
      reanalyzeExistingHotspot({ db, ai: mockAI, hotspotId: existing.id })
    ).rejects.toThrow(ValidationError);

    db.close();
  });
});
