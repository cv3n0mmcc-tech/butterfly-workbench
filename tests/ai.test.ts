import { describe, expect, it, vi } from "vitest";
import {
  MissingApiKeyError,
  createAIEngine,
  extractJsonObject,
  normalizeGeminiModel,
  resolveAIConfig,
} from "@/lib/ai";
import type { AnalysisQuestion, AppSettings, ProductProfile } from "@/lib/types";

const BASE_SETTINGS: AppSettings = {
  aiProvider: "gemini",
  geminiApiKey: "",
  geminiVisionModel: "gemini-helium",
  geminiTextModel: "gemini-helium",
  geminiBaseUrl: "",
  openaiBaseUrl: "https://api.openai.com/v1",
  openaiApiKey: "",
  openaiVisionModel: "gpt-4o",
  openaiTextModel: "gpt-4o",
  dailyHotspotLimit: 5,
  dailyScheduleTime: "08:30",
  accountPersona: "自然博物美学主理人，真诚温润",
};

const SAMPLE_PRODUCT: ProductProfile = {
  id: 1,
  name: "大蓝闪蝶胡桃木实木立体标本框",
  categoryTag: "家居美学",
  priceRange: "198-328元",
  coreSellingPoints: "天然物理结构色蝶翼、黑胡桃木深框",
  targetAudience: "书房软装与小众送礼人群",
  complianceNote: "正规人工繁育非保护物种",
  isDefault: true,
  createdAt: "2026-12-29",
  updatedAt: "2026-12-29",
};

const SAMPLE_QUESTIONS: AnalysisQuestion[] = [
  {
    id: 1,
    labelCode: "a",
    questionText: "用户为什么想点进来？",
    promptHint: "首图与标题钩子",
    isEnabled: true,
    sortOrder: 0,
    createdAt: "2026-12-29",
    updatedAt: "2026-12-29",
  },
  {
    id: 2,
    labelCode: "b",
    questionText: "用户为什么能看完？",
    promptHint: "完播留存节奏",
    isEnabled: true,
    sortOrder: 1,
    createdAt: "2026-12-29",
    updatedAt: "2026-12-29",
  },
];

describe("AI configuration & resilient JSON parser", () => {
  it("normalizes empty or deprecated Gemini model IDs to gemini-helium", () => {
    expect(normalizeGeminiModel("")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-2.0-flash")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-2.5-pro")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-1.5-pro")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-4-argon")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-4-neon")).toBe("gemini-4-neon");
    expect(normalizeGeminiModel("gemini-helium")).toBe("gemini-helium");
  });

  it("resolves UI key first, falls back to environment key, and throws MissingApiKeyError when absent", () => {
    expect(() => resolveAIConfig(BASE_SETTINGS, {} as NodeJS.ProcessEnv)).toThrow(
      MissingApiKeyError
    );

    const fromEnv = resolveAIConfig(BASE_SETTINGS, {
      GEMINI_API_KEY: "env-gemini-key",
    } as unknown as NodeJS.ProcessEnv);
    expect(fromEnv.apiKey).toBe("env-gemini-key");
    expect(fromEnv.visionModel).toBe("gemini-helium");

    const fromUi = resolveAIConfig(
      {
        ...BASE_SETTINGS,
        geminiApiKey: "ui-gemini-key",
        geminiTextModel: "gemini-2.0-flash",
      },
      { GEMINI_API_KEY: "env-gemini-key" } as unknown as NodeJS.ProcessEnv
    );
    expect(fromUi.apiKey).toBe("ui-gemini-key");
    expect(fromUi.textModel).toBe("gemini-helium");
  });

  it("extracts JSON cleanly from markdown fences and surrounding conversational text", () => {
    const rawFenced =
      "好的，这是为您拆解的结果：\n```json\n{\n  \"titles\": [\"标题A\", \"标题B\"],\n  \"score\": 95\n}\n```\n希望对您有帮助！";
    const parsed = extractJsonObject<{ titles: string[]; score: number }>(rawFenced);
    expect(parsed.titles).toEqual(["标题A", "标题B"]);
    expect(parsed.score).toBe(95);
  });
});

describe("Dual-protocol AI Engine workflows", () => {
  it("calls Gemini multimodal input for screenshot imitation and includes product & compliance context", async () => {
    const geminiCall = vi.fn().mockResolvedValue(
      JSON.stringify({
        referenceAnalysis: "原帖采用价格悬念+桌面暖光特写结构",
        titles: [
          "书桌摆了这只蓝闪蝶，朋友追着问链接🦋",
          "两百多买到的自然光影艺术品",
          "比鲜花更长久的小众生日礼物",
          "把热带雨林的钴蓝色装进胡桃木框",
        ],
        body: "清晨阳光落下来时，蝶翼结构色太美了。\n（正规人工繁育非保护物种）",
        tags: ["蝴蝶标本", "书房软装"],
        coverSuggestion: "窗边侧逆光拍摄木框与蝶翼光泽",
      })
    );

    const engine = createAIEngine({ geminiCall });
    const config = resolveAIConfig({
      ...BASE_SETTINGS,
      geminiApiKey: "test-gemini-key",
    });

    const res = await engine.generateFromScreenshots({
      images: [{ base64: "YWJj", mimeType: "image/jpeg" }],
      product: SAMPLE_PRODUCT,
      persona: BASE_SETTINGS.accountPersona,
      directionNote: "主打闺蜜生日礼物",
      config,
    });

    expect(geminiCall).toHaveBeenCalledTimes(1);
    const callArg = geminiCall.mock.calls[0][0];
    expect(callArg.model).toBe("gemini-helium");
    expect(callArg.images).toHaveLength(1);
    expect(callArg.prompt).toContain("大蓝闪蝶胡桃木实木立体标本框");
    expect(callArg.prompt).toContain("人工繁育");
    expect(res.titles).toHaveLength(4);
    expect(res.referenceAnalysis).toContain("价格悬念");
  });

  it("calls OpenAI-compatible /chat/completions endpoint for hotspot teardown and inspiration chat", async () => {
    const fetchFn = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || "{}"));
      const isChat = String(body.messages?.[0]?.content || "").includes("灵感共创");
      if (isChat) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    "```json\n{\"reply\":\"我们可以从‘永不凋谢的自然情书’切入。\",\"updatedPost\":{\"title\":\"七夕送他一只永不褪色的蓝闪蝶🦋\",\"altTitles\":[\"不撞款的纪念日礼物\"],\"body\":\"比起鲜花，胡桃木标本框能陪伴更久。（人工繁育非保护物种）\",\"tags\":[\"蝴蝶标本\",\"七夕礼物\"]}}\n```",
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  industryTag: "香薰礼盒",
                  promotedProduct: "琥珀晶石扩香",
                  sellingFormula: "反常识开场 + 感官光影特写 + 礼赠心智收口",
                  answers: [
                    { questionId: 1, answer: "价格与石头反差感极强" },
                    { questionId: 2, answer: "光影镜头切换紧凑有治愈感" },
                  ],
                  recommendedCopy: {
                    titles: ["把会发光的蓝闪蝶装进书房🦋"],
                    body: "光影流转间太治愈了（正规人工繁育非保护物种）",
                    tags: ["蝴蝶标本"],
                    migrationNote: "迁移晶石光影拍摄与礼赠锚点",
                  },
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    });

    const engine = createAIEngine({ fetchFn: fetchFn as unknown as typeof fetch });
    const config = resolveAIConfig({
      ...BASE_SETTINGS,
      aiProvider: "openai_compatible",
      openaiBaseUrl: "https://api.deepseek.example/v1/",
      openaiApiKey: "sk-custom-key",
      openaiTextModel: "deepseek-chat",
      openaiVisionModel: "qwen-vl-max",
    });

    const analysis = await engine.analyzeHotspotSellingLogic({
      hotspot: {
        title: "花两百买块会呼吸的香薰石头？",
        summaryOrContent: "晶石扩香种草视频",
        sourcePlatform: "B站好物",
        sourceType: "video",
      },
      questions: SAMPLE_QUESTIONS,
      defaultProduct: SAMPLE_PRODUCT,
      persona: BASE_SETTINGS.accountPersona,
      config,
    });

    expect(fetchFn).toHaveBeenCalledWith(
      "https://api.deepseek.example/v1/chat/completions",
      expect.objectContaining({ method: "POST" })
    );
    expect(analysis.answers).toHaveLength(2);
    expect(analysis.answers[0].labelCode).toBe("a");
    expect(analysis.recommendedCopy.titles[0]).toContain("蓝闪蝶");

    const chatTurn = await engine.chatInspirationTurn({
      messages: [],
      userText: "帮我构思一篇七夕送礼的帖子",
      images: [],
      linkedProduct: SAMPLE_PRODUCT,
      linkedHotspot: null,
      currentPost: null,
      persona: BASE_SETTINGS.accountPersona,
      config,
    });

    expect(chatTurn.reply).toContain("自然情书");
    expect(chatTurn.updatedPost?.title).toContain("蓝闪蝶");
  });
});
