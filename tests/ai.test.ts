import { describe, expect, it, vi } from "vitest";
import {
  MissingApiKeyError,
  buildAgentSystemInstruction,
  createAIEngine,
  extractJsonObject,
  normalizeGeminiImageModel,
  normalizeGeminiModel,
  resolveAIConfig,
} from "@/lib/ai";
import { DEFAULT_AGENT_DEFINITION } from "@/lib/db";
import type { AnalysisQuestion, AppSettings } from "@/lib/types";

const BASE_SETTINGS: AppSettings = {
  aiProvider: "gemini",
  geminiApiKey: "",
  geminiVisionModel: "gemini-helium",
  geminiTextModel: "gemini-helium",
  geminiImageModel: "gemini-nano-banana-2.1",
  geminiBaseUrl: "",
  openaiBaseUrl: "https://api.openai.com/v1",
  openaiApiKey: "",
  openaiVisionModel: "gpt-4o",
  openaiTextModel: "gpt-4o",
  openaiImageModel: "gpt-image-1",
  dailyHotspotLimit: 5,
  dailyScheduleTime: "08:30",
  accountPersona: DEFAULT_AGENT_DEFINITION.audienceAndTone,
  agentDefinition: DEFAULT_AGENT_DEFINITION,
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

describe("AI configuration, Agent prompt & resilient JSON parser", () => {
  it("normalizes empty or deprecated Gemini text and image model IDs", () => {
    expect(normalizeGeminiModel("")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-2.0-flash")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-2.5-pro")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-1.5-pro")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-4-argon")).toBe("gemini-helium");
    expect(normalizeGeminiModel("gemini-4-neon")).toBe("gemini-4-neon");

    expect(normalizeGeminiImageModel("")).toBe("gemini-nano-banana-2.1");
    expect(normalizeGeminiImageModel("gemini-2.5-flash-image")).toBe(
      "gemini-nano-banana-2.1"
    );
    expect(normalizeGeminiImageModel("imagen-3.0")).toBe(
      "gemini-nano-banana-2.1"
    );
    expect(normalizeGeminiImageModel("gemini-nano-banana-3")).toBe(
      "gemini-nano-banana-3"
    );
  });

  it("compiles Butterfly Specimen Content Creation Agent system prompt with all dimensions", () => {
    const prompt = buildAgentSystemInstruction(
      DEFAULT_AGENT_DEFINITION,
      "拆解图文点击勾子"
    );
    expect(prompt).toContain("蝴蝶标本内容创作 Agent");
    expect(prompt).toContain("人工繁育");
    expect(prompt).toContain("拆解图文点击勾子");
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
    expect(fromEnv.imageModel).toBe("gemini-nano-banana-2.1");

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

describe("3-Step Screenshot Hook Imitation, Photo Editing & Dual-Protocol AI Engine", () => {
  it("dissects title+image click-hook synergy, imitates butterfly titles, and expands copy from chosen title", async () => {
    const geminiCall = vi
      .fn()
      .mockResolvedValueOnce(
        JSON.stringify({
          hookBreakdown: {
            extractedTitle: "花两百买块会呼吸的石头？",
            imageHook: "窗边侧逆光木桌特写，主体晶石泛起暖金折射光",
            titleHook: "用价格与“会呼吸”的反常识拟人制造好奇缺口",
            synergyLogic:
              "画面给出高审美氛围确认，标题用反差疑问制造信息差，读者必须点进去看清是什么好物",
            reusableFormula: "高质感局部光影特写（图）+ 反常识价格/特性疑问（标题）",
          },
          titleOptions: [
            {
              title: "没有一滴蓝色颜料？阳光照进来它在发光🦋",
              angle: "博物奇观",
              hookMatch: "复用反常识疑问+蝶翼侧逆光微距特写",
            },
            {
              title: "花两百多把雨林装进木框？放书桌被问爆",
              angle: "悬念反差",
              hookMatch: "复用价格反差+书桌光影实拍图",
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        JSON.stringify({
          body: "很多人第一眼以为这是印上去的颜料，其实蓝闪蝶的翅膀全靠天然物理结构色折射光线✨\n\n🦋 正规人工繁育非保护物种，安心收藏。",
          tags: ["蝴蝶标本", "大蓝闪蝶", "书房软装"],
          coverSuggestion: "侧逆光拍摄蝶翼钴蓝折射细节，与标题“在发光”呼应",
          altTitles: ["阳光一照就变色的自然标本框"],
        })
      );

    const engine = createAIEngine({ geminiCall });
    const config = resolveAIConfig({
      ...BASE_SETTINGS,
      geminiApiKey: "test-gemini-key",
    });

    const step12 = await engine.analyzeScreenshotAndImitateTitles({
      images: [{ base64: "YWJj", mimeType: "image/jpeg" }],
      originalTitle: "花两百买块会呼吸的石头？",
      directionNote: "主打物理结构色",
      agent: DEFAULT_AGENT_DEFINITION,
      config,
    });

    expect(step12.hookBreakdown.synergyLogic).toContain("信息差");
    expect(step12.titleOptions).toHaveLength(2);
    expect(step12.titles[0]).toContain("发光");
    expect(geminiCall.mock.calls[0][0].systemInstruction).toContain(
      "蝴蝶标本内容创作 Agent"
    );

    const step3 = await engine.expandCopyFromTitle({
      selectedTitle: step12.titles[0],
      hookBreakdown: step12.hookBreakdown,
      agent: DEFAULT_AGENT_DEFINITION,
      config,
    });

    expect(geminiCall.mock.calls[1][0].prompt).toContain(step12.titles[0]);
    expect(step3.body).toContain("物理结构色");
    expect(step3.tags).toContain("蝴蝶标本");
  });

  it("refines a generated title iteratively with user instruction while keeping hook logic", async () => {
    const geminiCall = vi.fn().mockResolvedValue(
      JSON.stringify({
        rationale: "压缩至14字并强化送闺蜜礼物的仪式感钩子",
        titleOptions: [
          {
            title: "送闺蜜一只不会凋谢的蓝闪蝶🦋",
            angle: "送礼心智",
            hookMatch: "14字精炼直击送礼不撞款",
          },
          {
            title: "闺蜜拆盒尖叫的会发光蝴蝶框✨",
            angle: "悬念反差",
            hookMatch: "强化拆盒瞬间情绪与发光钩子",
          },
        ],
      })
    );

    const engine = createAIEngine({ geminiCall });
    const config = resolveAIConfig({
      ...BASE_SETTINGS,
      geminiApiKey: "test-gemini-key",
    });

    const refined = await engine.refineTitleWithAI({
      currentTitle: "把一整片雨林的晨光，装进书桌一角🦋",
      instruction: "改成送闺蜜生日礼物角度，15字以内",
      hookBreakdown: {
        extractedTitle: "原帖标题",
        imageHook: "窗边侧逆光特写",
        titleHook: "发光悬念",
        synergyLogic: "光影+悬念配合引流",
        reusableFormula: "光影图+反差标题",
      },
      agent: DEFAULT_AGENT_DEFINITION,
      config,
    });

    expect(geminiCall).toHaveBeenCalledTimes(1);
    expect(geminiCall.mock.calls[0][0].prompt).toContain("送闺蜜生日礼物");
    expect(geminiCall.mock.calls[0][0].prompt).toContain("光影+悬念配合引流");
    expect(refined.titles).toHaveLength(2);
    expect(refined.rationale).toContain("送闺蜜");
  });

  it("edits user-shot butterfly specimen photos via Gemini Nano Banana and OpenAI-compatible /images/edits", async () => {
    const geminiImageCall = vi.fn().mockResolvedValue({
      base64: Buffer.from("edited-png-bytes").toString("base64"),
      mimeType: "image/png",
      modelUsed: "gemini-nano-banana-2.1",
      aiNote: "已去反光并替换为黑胡桃木暖光桌面",
    });

    const fetchFn = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            {
              b64_json: Buffer.from("openai-edited-bytes").toString("base64"),
              revised_prompt: "warm walnut desk lighting",
            },
          ],
        }),
        { status: 200 }
      )
    );

    const engine = createAIEngine({
      geminiImageCall,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    const geminiConfig = resolveAIConfig({
      ...BASE_SETTINGS,
      geminiApiKey: "test-gemini-key",
    });
    const geminiEdited = await engine.editPostImage({
      image: { base64: "YWJj", mimeType: "image/jpeg" },
      instruction: "把背景换成暖阳胡桃木书桌并去掉玻璃反光",
      aspectRatio: "3:4",
      agent: DEFAULT_AGENT_DEFINITION,
      config: geminiConfig,
    });
    expect(geminiImageCall).toHaveBeenCalledTimes(1);
    expect(geminiImageCall.mock.calls[0][0].model).toBe("gemini-nano-banana-2.1");
    expect(geminiImageCall.mock.calls[0][0].aspectRatio).toBe("3:4");
    expect(geminiImageCall.mock.calls[0][0].prompt).toContain("蝴蝶标本");
    expect(geminiEdited.mimeType).toBe("image/png");

    const openaiConfig = resolveAIConfig({
      ...BASE_SETTINGS,
      aiProvider: "openai_compatible",
      openaiBaseUrl: "https://api.openai.example/v1",
      openaiApiKey: "sk-test",
      openaiImageModel: "gpt-image-1",
    });
    const openaiEdited = await engine.editPostImage({
      image: { base64: "YWJj", mimeType: "image/png" },
      instruction: "增强蝶翼蓝光通透感",
      aspectRatio: "1:1",
      agent: DEFAULT_AGENT_DEFINITION,
      config: openaiConfig,
    });
    expect(fetchFn).toHaveBeenCalledWith(
      "https://api.openai.example/v1/images/edits",
      expect.objectContaining({ method: "POST" })
    );
    expect(openaiEdited.modelUsed).toBe("gpt-image-1");
  });

  it("calls OpenAI-compatible /chat/completions endpoint for hotspot teardown and inspiration chat with Agent prompt", async () => {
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
      agent: DEFAULT_AGENT_DEFINITION,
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
      linkedHotspot: null,
      currentPost: null,
      agent: DEFAULT_AGENT_DEFINITION,
      config,
    });

    expect(chatTurn.reply).toContain("自然情书");
    expect(chatTurn.updatedPost?.title).toContain("蓝闪蝶");
  });
});
