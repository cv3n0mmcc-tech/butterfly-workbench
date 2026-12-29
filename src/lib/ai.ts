import { GoogleGenAI } from "@google/genai";
import type {
  AIProviderType,
  AnalysisQuestion,
  AppSettings,
  ChatMessage,
  HotspotAnswer,
  HotspotItem,
  HotspotSourceType,
  ProductProfile,
  RecommendedCopy,
  StructuredPostDraft,
} from "./types";

export class MissingApiKeyError extends Error {
  readonly code = "MISSING_API_KEY";
  constructor(provider: AIProviderType) {
    super(
      provider === "gemini"
        ? "尚未配置 Gemini API Key，请点击右上角「AI 接口设置」填写密钥后再试。"
        : "尚未配置自定义 AI 接口的 API Key，请点击右上角「AI 接口设置」完成配置后再试。"
    );
    this.name = "MissingApiKeyError";
  }
}

export interface InlineImageInput {
  base64: string;
  mimeType: string;
}

export interface ResolvedAIConfig {
  provider: AIProviderType;
  apiKey: string;
  baseUrl: string;
  visionModel: string;
  textModel: string;
}

export interface GeminiCallParams {
  apiKey: string;
  baseUrl?: string;
  model: string;
  systemInstruction: string;
  prompt: string;
  images?: InlineImageInput[];
  jsonSchema?: Record<string, unknown>;
}

export type GeminiCaller = (params: GeminiCallParams) => Promise<string>;

export interface RawHotspotCandidate {
  sourceType: HotspotSourceType;
  sourcePlatform: string;
  title: string;
  summaryOrContent: string;
  originalUrl: string;
  coverImageUrl?: string;
  engagementMetric?: string;
}

export interface FilteredCandidateSelection {
  index: number;
  industryTag: string;
  promotedProduct: string;
  reason: string;
}

export interface ScreenshotGenerationResult {
  referenceAnalysis: string;
  titles: string[];
  body: string;
  tags: string[];
  coverSuggestion: string;
}

export interface HotspotAIAnalysisResult {
  industryTag: string;
  promotedProduct: string;
  sellingFormula: string;
  answers: HotspotAnswer[];
  recommendedCopy: RecommendedCopy;
}

const DEPRECATED_GEMINI_PREFIXES = [
  "gemini-2.5",
  "gemini-2.0",
  "gemini-1.5",
  "gemini-1.0",
  "gemini-4-argon",
  "gemini-pro",
];

export function normalizeGeminiModel(model?: string): string {
  const trimmed = (model || "").trim();
  if (!trimmed) return "gemini-helium";
  const lower = trimmed.toLowerCase();
  if (DEPRECATED_GEMINI_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return "gemini-helium";
  }
  return trimmed;
}

export function resolveAIConfig(
  settings: AppSettings,
  env: NodeJS.ProcessEnv = process.env
): ResolvedAIConfig {
  if (settings.aiProvider === "gemini") {
    const apiKey = (
      settings.geminiApiKey.trim() ||
      env.GEMINI_API_KEY?.trim() ||
      ""
    ).trim();
    if (!apiKey) {
      throw new MissingApiKeyError("gemini");
    }
    return {
      provider: "gemini",
      apiKey,
      baseUrl: settings.geminiBaseUrl.trim(),
      visionModel: normalizeGeminiModel(settings.geminiVisionModel),
      textModel: normalizeGeminiModel(settings.geminiTextModel),
    };
  }

  const apiKey = (
    settings.openaiApiKey.trim() ||
    env.OPENAI_API_KEY?.trim() ||
    ""
  ).trim();
  if (!apiKey) {
    throw new MissingApiKeyError("openai_compatible");
  }
  const baseUrl = (
    settings.openaiBaseUrl.trim() || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");

  return {
    provider: "openai_compatible",
    apiKey,
    baseUrl,
    visionModel: settings.openaiVisionModel.trim() || "gpt-4o",
    textModel: settings.openaiTextModel.trim() || "gpt-4o",
  };
}

export function extractJsonObject<T>(raw: string): T {
  const text = (raw || "").trim();
  if (!text) {
    throw new Error("AI 返回内容为空，无法解析结果");
  }

  // 1. Direct parse
  try {
    return JSON.parse(text) as T;
  } catch {
    // continue
  }

  // 2. Markdown code block ```json ... ```
  const fencedMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    try {
      return JSON.parse(fencedMatch[1].trim()) as T;
    } catch {
      // continue
    }
  }

  // 3. First balanced-looking JSON object or array
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = text.slice(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // continue
    }
  }

  throw new Error(`AI 返回格式无法解析为 JSON：${text.slice(0, 140)}`);
}

async function defaultGeminiCaller(params: GeminiCallParams): Promise<string> {
  const client = new GoogleGenAI({
    apiKey: params.apiKey,
    ...(params.baseUrl
      ? { httpOptions: { baseUrl: params.baseUrl } }
      : {}),
  });

  const hasImages = Boolean(params.images && params.images.length > 0);
  const input = hasImages
    ? [
        ...(params.images || []).map((img) => ({
          type: "image" as const,
          data: img.base64,
          mime_type: img.mimeType as
            | "image/jpeg"
            | "image/png"
            | "image/webp"
            | "image/gif",
        })),
        { type: "text" as const, text: params.prompt },
      ]
    : params.prompt;

  const interaction = await client.interactions.create({
    model: params.model,
    system_instruction: params.systemInstruction,
    input,
    ...(params.jsonSchema
      ? {
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: params.jsonSchema,
          },
        }
      : {}),
  } as Parameters<typeof client.interactions.create>[0]);

  const outputText =
    "output_text" in interaction ? interaction.output_text : null;
  if (!outputText) {
    throw new Error("Gemini 未返回有效文本结果");
  }
  return outputText;
}

function buildProductContextBlock(product?: ProductProfile | null): string {
  if (!product) {
    return [
      "【推销商品类目】蝴蝶标本（实木装裱立体标本框 / 自然博物美学礼盒）",
      "【合规底线】必须在文案末尾温和自然地注明：正规人工繁育非保护物种，严禁出现“野生捕捉/国家保护动物/全网最低/100%/第一”等违禁词。",
    ].join("\n");
  }
  return [
    `【本次主推蝴蝶标本商品】${product.name}（${product.categoryTag}，参考价位：${product.priceRange}）`,
    `【核心卖点】${product.coreSellingPoints}`,
    `【目标受众】${product.targetAudience}`,
    `【合规说明（需自然融入文末）】${product.complianceNote}；严禁使用“最/第一/100%/全网最低/野生捕捉”等小红书极限词或野生动物风险词。`,
  ].join("\n");
}

export function createAIEngine(deps?: {
  geminiCall?: GeminiCaller;
  fetchFn?: typeof fetch;
}) {
  const geminiCall = deps?.geminiCall ?? defaultGeminiCaller;
  const fetchFn = deps?.fetchFn ?? globalThis.fetch;

  async function invokeLLM(opts: {
    config: ResolvedAIConfig;
    mode: "vision" | "text";
    systemInstruction: string;
    prompt: string;
    images?: InlineImageInput[];
    jsonSchema?: Record<string, unknown>;
  }): Promise<string> {
    const model =
      opts.mode === "vision" ? opts.config.visionModel : opts.config.textModel;

    if (opts.config.provider === "gemini") {
      return geminiCall({
        apiKey: opts.config.apiKey,
        baseUrl: opts.config.baseUrl || undefined,
        model,
        systemInstruction: opts.systemInstruction,
        prompt: opts.prompt,
        images: opts.images,
        jsonSchema: opts.jsonSchema,
      });
    }

    const userContent =
      opts.images && opts.images.length > 0
        ? [
            ...opts.images.map((img) => ({
              type: "image_url",
              image_url: {
                url: `data:${img.mimeType};base64,${img.base64}`,
              },
            })),
            { type: "text", text: opts.prompt },
          ]
        : opts.prompt;

    const res = await fetchFn(`${opts.config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opts.config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: opts.systemInstruction },
          { role: "user", content: userContent },
        ],
        temperature: 0.7,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `自定义 AI 接口请求失败 (HTTP ${res.status}): ${errText.slice(0, 180)}`
      );
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error("自定义 AI 接口未返回 message.content");
    }
    return text;
  }

  async function testConnection(
    config: ResolvedAIConfig
  ): Promise<{ ok: boolean; model: string; reply: string }> {
    const raw = await invokeLLM({
      config,
      mode: "text",
      systemInstruction: "你是一个简洁的连通性测试助手。",
      prompt: "请仅回复一句简短问候：蝶语工作台 AI 连接正常。",
    });
    return {
      ok: true,
      model: config.textModel,
      reply: raw.trim().slice(0, 120),
    };
  }

  async function generateFromScreenshots(params: {
    images: InlineImageInput[];
    product: ProductProfile | null;
    persona: string;
    directionNote?: string;
    config: ResolvedAIConfig;
  }): Promise<ScreenshotGenerationResult> {
    if (!params.images.length) {
      throw new Error("请至少上传 1 张小红书参考帖截图");
    }

    const schema = {
      type: "object",
      properties: {
        referenceAnalysis: {
          type: "string",
          description: "拆解原帖截图的视觉构图、标题句式与种草节奏亮点",
        },
        titles: {
          type: "array",
          items: { type: "string" },
          description: "4个不同切入角度的小红书标题（好奇反差、场景氛围、送礼痛点、博物审美），均控制在20字以内",
        },
        body: {
          type: "string",
          description: "分段清晰、有呼吸感的小红书种草正文，含克制高级Emoji及文末人工繁育合规说明",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "6个精准小红书话题标签（不带#号前缀）",
        },
        coverSuggestion: {
          type: "string",
          description: "针对蝴蝶标本实拍的封面构图与光线建议",
        },
      },
      required: [
        "referenceAnalysis",
        "titles",
        "body",
        "tags",
        "coverSuggestion",
      ],
    };

    const systemInstruction = [
      "你是资深小红书高审美家居与礼赠类目爆款操盘手，专精「蝴蝶标本」类目种草转化。",
      `【账号人设与文风】${params.persona}`,
      "拒绝廉价喊麦硬广腔（如“家人们谁懂啊、买它、全网最低”），用真实场景、光影细节和情绪共鸣打动用户。",
      "请严格输出合法 JSON 对象，包含字段：referenceAnalysis, titles (4条字符串数组), body, tags (字符串数组，不带#), coverSuggestion。",
    ].join("\n");

    const prompt = [
      "请仔细观察上传的小红书参考帖子截图（封面构图、文字排版、标题钩子、正文叙事结构或评论互动痛点），先提炼它能火的底层结构，再把这套结构迁移改写为一篇推销我们蝴蝶标本的高转化小红书笔记。",
      buildProductContextBlock(params.product),
      params.directionNote?.trim()
        ? `【本次运营补充侧重】${params.directionNote.trim()}`
        : "",
      "请直接输出 JSON。",
    ]
      .filter(Boolean)
      .join("\n\n");

    const raw = await invokeLLM({
      config: params.config,
      mode: "vision",
      systemInstruction,
      prompt,
      images: params.images,
      jsonSchema: schema,
    });

    const parsed = extractJsonObject<ScreenshotGenerationResult>(raw);
    return {
      referenceAnalysis: parsed.referenceAnalysis || "",
      titles: Array.isArray(parsed.titles) ? parsed.titles.slice(0, 5) : [],
      body: parsed.body || "",
      tags: Array.isArray(parsed.tags)
        ? parsed.tags.map((t) => String(t).replace(/^#+/, "").trim()).filter(Boolean)
        : [],
      coverSuggestion: parsed.coverSuggestion || "",
    };
  }

  async function rewriteDraft(params: {
    draftTitle: string;
    draftBody: string;
    selectedText?: string;
    action:
      | "more_natural"
      | "shorten"
      | "gift_angle"
      | "regenerate_titles"
      | "fix_compliance";
    product?: ProductProfile | null;
    persona: string;
    config: ResolvedAIConfig;
  }): Promise<{ titles?: string[]; rewrittenText: string }> {
    const actionGuides: Record<typeof params.action, string> = {
      more_natural: "改写得更有小红书真人分享的松弛感与画面细节，去掉生硬推销感",
      shorten: "精简篇幅约30%，保留核心情绪钩子与卖点，短句分段更利落",
      gift_angle: "强化“小众不撞款高级礼赠、比鲜花更长久陪伴”的送礼下单冲动",
      regenerate_titles: "基于当前正文重新构思4个极具点击欲的小红书标题（20字内）",
      fix_compliance:
        "清理所有极限绝对化违禁词与野生动物敏感词，并自然补上“正规人工繁育非保护物种”合规说明",
    };

    const schema = {
      type: "object",
      properties: {
        titles: { type: "array", items: { type: "string" } },
        rewrittenText: { type: "string" },
      },
      required: ["rewrittenText"],
    };

    const prompt = [
      `【改写目标】${actionGuides[params.action]}`,
      buildProductContextBlock(params.product),
      `【当前主标题】${params.draftTitle}`,
      `【当前完整正文】\n${params.draftBody}`,
      params.selectedText?.trim()
        ? `【仅需针对以下选中片段输出替换文本到 rewrittenText】\n${params.selectedText.trim()}`
        : "【请将改写后的完整正文输出到 rewrittenText；若是换标题任务，请同时在 titles 数组输出4个新标题】",
      "请直接输出 JSON：{ \"titles\": [...], \"rewrittenText\": \"...\" }",
    ].join("\n\n");

    const raw = await invokeLLM({
      config: params.config,
      mode: "text",
      systemInstruction: `你是小红书蝴蝶标本类目内容精修编辑。人设口吻：${params.persona}。严格输出 JSON。`,
      prompt,
      jsonSchema: schema,
    });

    return extractJsonObject<{ titles?: string[]; rewrittenText: string }>(raw);
  }

  async function filterProductHotspotCandidates(params: {
    candidates: RawHotspotCandidate[];
    limit: number;
    config: ResolvedAIConfig;
  }): Promise<FilteredCandidateSelection[]> {
    if (params.candidates.length === 0) return [];

    const schema = {
      type: "object",
      properties: {
        selections: {
          type: "array",
          items: {
            type: "object",
            properties: {
              index: { type: "integer" },
              industryTag: { type: "string" },
              promotedProduct: { type: "string" },
              reason: { type: "string" },
            },
            required: ["index", "industryTag", "promotedProduct", "reason"],
          },
        },
      },
      required: ["selections"],
    };

    const candidateListText = params.candidates
      .map(
        (c, idx) =>
          `[${idx}] (${c.sourcePlatform} / ${c.sourceType}) 标题：${c.title} | 摘要：${c.summaryOrContent.slice(0, 140)}`
      )
      .join("\n");

    const prompt = [
      `请从以下候选高热度视频与文章中，严格筛选出最多 ${params.limit} 条【具有明确实物产品/消费品牌背景、可拆解其推销带货逻辑】的跨行业案例。`,
      "【一票否决（严禁入选）】：明星娱乐八卦、影视综艺、电子游戏/手游动漫、纯搞笑段子、体育赛事、时政社会新闻、宏观股评财报，以及没有任何具体推销产品逻辑的内容。",
      "【优先入选】：跨行业实物好物（如香薰蜡烛、家居软装、文创礼品、小众首饰、潮玩手办、茶器咖啡、鲜花绿植、桌面数码好物、美妆礼盒等），能从中借鉴如何把产品卖爆的切入点。",
      `候选列表：\n${candidateListText}`,
      "请输出 JSON：{ \"selections\": [{ \"index\": 候选编号数字, \"industryTag\": \"所属产品行业如香薰家居\", \"promotedProduct\": \"核心被推销产品名\", \"reason\": \"入选理由\" }] }",
    ].join("\n\n");

    const raw = await invokeLLM({
      config: params.config,
      mode: "text",
      systemInstruction:
        "你是严苛的跨行业消费品带货案例筛选官，零容忍泛娱乐内容，严格输出 JSON。",
      prompt,
      jsonSchema: schema,
    });

    const parsed = extractJsonObject<{
      selections: FilteredCandidateSelection[];
    }>(raw);
    return (parsed.selections || []).filter(
      (s) =>
        Number.isInteger(s.index) &&
        s.index >= 0 &&
        s.index < params.candidates.length
    );
  }

  async function analyzeHotspotSellingLogic(params: {
    hotspot: {
      title: string;
      summaryOrContent: string;
      sourcePlatform: string;
      sourceType: HotspotSourceType;
      industryTag?: string;
      promotedProduct?: string;
      images?: InlineImageInput[];
    };
    questions: AnalysisQuestion[];
    defaultProduct: ProductProfile | null;
    persona: string;
    config: ResolvedAIConfig;
  }): Promise<HotspotAIAnalysisResult> {
    const enabledQuestions = params.questions.filter((q) => q.isEnabled);
    if (enabledQuestions.length === 0) {
      throw new Error("请至少启用 1 个拆解问题后再执行分析");
    }

    const schema = {
      type: "object",
      properties: {
        industryTag: { type: "string" },
        promotedProduct: { type: "string" },
        sellingFormula: { type: "string" },
        answers: {
          type: "array",
          items: {
            type: "object",
            properties: {
              questionId: { type: "integer" },
              answer: { type: "string" },
            },
            required: ["questionId", "answer"],
          },
        },
        recommendedCopy: {
          type: "object",
          properties: {
            titles: { type: "array", items: { type: "string" } },
            body: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
            migrationNote: { type: "string" },
            coverSuggestion: { type: "string" },
          },
          required: ["titles", "body", "tags", "migrationNote"],
        },
      },
      required: [
        "industryTag",
        "promotedProduct",
        "sellingFormula",
        "answers",
        "recommendedCopy",
      ],
    };

    const questionBlock = enabledQuestions
      .map(
        (q) =>
          `- questionId=${q.id} (${q.labelCode}) 问题：「${q.questionText}」${
            q.promptHint ? `（拆解提示：${q.promptHint}）` : ""
          }`
      )
      .join("\n");

    const prompt = [
      "请深度拆解下面这条跨行业热门产品内容的【推销产品底层逻辑】，逐条回答我的问题清单，并将这套卖货逻辑跨界迁移到我的「蝴蝶标本」类目，生成一篇推荐小红书带货文案。",
      `【原内容来源】${params.hotspot.sourcePlatform}（${params.hotspot.sourceType}）`,
      `【原内容标题】${params.hotspot.title}`,
      `【原内容详情/摘要】${params.hotspot.summaryOrContent}`,
      params.hotspot.industryTag
        ? `【初步行业归类】${params.hotspot.industryTag} / ${params.hotspot.promotedProduct || ""}`
        : "",
      `【必须逐条回答的问题清单】\n${questionBlock}`,
      buildProductContextBlock(params.defaultProduct),
      "请输出严格 JSON：{ industryTag, promotedProduct, sellingFormula (一句话可复用推销公式), answers: [{ questionId, answer }], recommendedCopy: { titles (3个20字内小红书标题), body (分段种草正文，含合规说明), tags (不带#的话题数组), migrationNote (说明是如何把原行业卖货逻辑迁移到蝴蝶标本的), coverSuggestion } }",
    ]
      .filter(Boolean)
      .join("\n\n");

    const hasImages = Boolean(
      params.hotspot.images && params.hotspot.images.length > 0
    );

    const raw = await invokeLLM({
      config: params.config,
      mode: hasImages ? "vision" : "text",
      systemInstruction: `你是顶尖跨行业消费品卖货逻辑拆解专家与蝴蝶标本小红书文案主笔。人设：${params.persona}。严格输出 JSON。`,
      prompt,
      images: params.hotspot.images,
      jsonSchema: schema,
    });

    const parsed = extractJsonObject<{
      industryTag: string;
      promotedProduct: string;
      sellingFormula: string;
      answers: Array<{ questionId: number; answer: string }>;
      recommendedCopy: RecommendedCopy;
    }>(raw);

    const answerMap = new Map(
      (parsed.answers || []).map((a) => [Number(a.questionId), a.answer])
    );

    const normalizedAnswers: HotspotAnswer[] = enabledQuestions.map((q, idx) => ({
      questionId: q.id,
      labelCode: q.labelCode,
      questionText: q.questionText,
      answer:
        answerMap.get(q.id) ||
        parsed.answers?.[idx]?.answer ||
        "（AI 未针对该问题返回独立段落，请点击重新拆解）",
    }));

    return {
      industryTag:
        parsed.industryTag || params.hotspot.industryTag || "跨界好物",
      promotedProduct:
        parsed.promotedProduct || params.hotspot.promotedProduct || "热销单品",
      sellingFormula: parsed.sellingFormula || "",
      answers: normalizedAnswers,
      recommendedCopy: {
        titles: Array.isArray(parsed.recommendedCopy?.titles)
          ? parsed.recommendedCopy.titles
          : [],
        body: parsed.recommendedCopy?.body || "",
        tags: Array.isArray(parsed.recommendedCopy?.tags)
          ? parsed.recommendedCopy.tags
              .map((t) => String(t).replace(/^#+/, "").trim())
              .filter(Boolean)
          : [],
        migrationNote: parsed.recommendedCopy?.migrationNote || "",
        coverSuggestion: parsed.recommendedCopy?.coverSuggestion || "",
      },
    };
  }

  async function chatInspirationTurn(params: {
    messages: ChatMessage[];
    userText: string;
    images?: InlineImageInput[];
    linkedProduct: ProductProfile | null;
    linkedHotspot: HotspotItem | null;
    currentPost: StructuredPostDraft | null;
    persona: string;
    config: ResolvedAIConfig;
  }): Promise<{ reply: string; updatedPost: StructuredPostDraft | null }> {
    const schema = {
      type: "object",
      properties: {
        reply: {
          type: "string",
          description: "与用户的自然对话回复，给出选题建议、拆解思路或修改说明",
        },
        shouldUpdatePost: {
          type: "boolean",
          description: "本轮是否生成或修改了小红书帖子草稿",
        },
        updatedPost: {
          type: "object",
          properties: {
            title: { type: "string" },
            altTitles: { type: "array", items: { type: "string" } },
            body: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
            coverSuggestion: { type: "string" },
          },
          required: ["title", "altTitles", "body", "tags"],
        },
      },
      required: ["reply"],
    };

    const historyText = params.messages
      .slice(-10)
      .map(
        (m) => `${m.role === "user" ? "运营者" : "AI策划"}：${m.content}`
      )
      .join("\n");

    const prompt = [
      buildProductContextBlock(params.linkedProduct),
      params.linkedHotspot
        ? `【当前借鉴的跨界卖货逻辑案例】行业：${params.linkedHotspot.industryTag} | 产品：${params.linkedHotspot.promotedProduct} | 卖货公式：${params.linkedHotspot.sellingFormula}`
        : "",
      params.currentPost
        ? `【右侧画布当前帖子草稿】\n标题：${params.currentPost.title}\n正文：${params.currentPost.body}\n标签：${params.currentPost.tags.join(", ")}`
        : "【右侧画布当前尚无成稿，若用户提出了构思或要求写帖，请直接同步生成完整帖子到 updatedPost】",
      historyText ? `【近期对话上下文】\n${historyText}` : "",
      `【运营者最新想法/指令】\n${params.userText}`,
      "请输出 JSON：{ \"reply\": \"给用户的对话回复\", \"shouldUpdatePost\": true或false, \"updatedPost\": { \"title\": \"主标题\", \"altTitles\": [\"备选标题1\", \"备选标题2\"], \"body\": \"分段小红书正文（含人工繁育合规说明）\", \"tags\": [\"标签1\", \"标签2\"], \"coverSuggestion\": \"配图建议\" } }。只要用户的想法足以生成或调整帖子，都请把最新完整成稿填入 updatedPost。",
    ]
      .filter(Boolean)
      .join("\n\n");

    const hasImages = Boolean(params.images && params.images.length > 0);

    const raw = await invokeLLM({
      config: params.config,
      mode: hasImages ? "vision" : "text",
      systemInstruction: `你是小红书蝴蝶标本灵感共创搭档。人设风格：${params.persona}。善于把用户的零散构思迅速落地为高审美、高转化的小红书帖子。严格输出 JSON。`,
      prompt,
      images: params.images,
      jsonSchema: schema,
    });

    const parsed = extractJsonObject<{
      reply: string;
      shouldUpdatePost?: boolean;
      updatedPost?: StructuredPostDraft | null;
    }>(raw);

    const post =
      parsed.updatedPost && parsed.updatedPost.title && parsed.updatedPost.body
        ? {
            title: parsed.updatedPost.title,
            altTitles: Array.isArray(parsed.updatedPost.altTitles)
              ? parsed.updatedPost.altTitles
              : [],
            body: parsed.updatedPost.body,
            tags: Array.isArray(parsed.updatedPost.tags)
              ? parsed.updatedPost.tags
                  .map((t) => String(t).replace(/^#+/, "").trim())
                  .filter(Boolean)
              : [],
            coverSuggestion: parsed.updatedPost.coverSuggestion || "",
          }
        : null;

    return {
      reply: parsed.reply || "已为您整理好思路与草稿。",
      updatedPost: parsed.shouldUpdatePost === false ? null : post,
    };
  }

  return {
    testConnection,
    generateFromScreenshots,
    rewriteDraft,
    filterProductHotspotCandidates,
    analyzeHotspotSellingLogic,
    chatInspirationTurn,
  };
}

export type AIEngine = ReturnType<typeof createAIEngine>;

const globalForAI = globalThis as unknown as {
  __butterflyAIEngine?: AIEngine;
};

export function getAIEngine(): AIEngine {
  if (!globalForAI.__butterflyAIEngine) {
    globalForAI.__butterflyAIEngine = createAIEngine();
  }
  return globalForAI.__butterflyAIEngine;
}
