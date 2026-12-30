import { GoogleGenAI } from "@google/genai";
import { DEFAULT_AGENT_DEFINITION } from "./db";
import type {
  AIProviderType,
  AgentDefinition,
  AnalysisQuestion,
  AppSettings,
  ChatMessage,
  HotspotAnswer,
  HotspotItem,
  HotspotSourceType,
  ImitatedTitleOption,
  PhotoAspectRatio,
  RecommendedCopy,
  ScreenshotHookBreakdown,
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
  imageModel: string;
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

export interface GeminiImageCallParams {
  apiKey: string;
  baseUrl?: string;
  model: string;
  prompt: string;
  image: InlineImageInput;
  aspectRatio?: PhotoAspectRatio;
}

export interface EditedImageResult {
  base64: string;
  mimeType: string;
  modelUsed: string;
  aiNote: string;
}

export type GeminiCaller = (params: GeminiCallParams) => Promise<string>;
export type GeminiImageCaller = (
  params: GeminiImageCallParams
) => Promise<EditedImageResult>;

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

export interface ScreenshotHookAndTitlesResult {
  hookBreakdown: ScreenshotHookBreakdown;
  referenceAnalysis: string;
  titleOptions: ImitatedTitleOption[];
  titles: string[];
}

export interface ScreenshotCopyExpansionResult {
  body: string;
  tags: string[];
  coverSuggestion: string;
  altTitles: string[];
}

export interface ScreenshotGenerationResult
  extends ScreenshotHookAndTitlesResult,
    ScreenshotCopyExpansionResult {}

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

const DEPRECATED_GEMINI_IMAGE_PREFIXES = [
  "gemini-2.5-flash-image",
  "gemini-2.0",
  "imagen-",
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

export function normalizeGeminiImageModel(model?: string): string {
  const trimmed = (model || "").trim();
  if (!trimmed) return "gemini-nano-banana-2.1";
  const lower = trimmed.toLowerCase();
  if (
    DEPRECATED_GEMINI_IMAGE_PREFIXES.some((prefix) => lower.startsWith(prefix))
  ) {
    return "gemini-nano-banana-2.1";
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
      imageModel: normalizeGeminiImageModel(settings.geminiImageModel),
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
    imageModel: settings.openaiImageModel?.trim() || "gpt-image-1",
  };
}

export function buildAgentSystemInstruction(
  agent: AgentDefinition | null | undefined,
  taskDirective: string
): string {
  const active = agent || DEFAULT_AGENT_DEFINITION;
  return [
    `【Agent 身份】${active.name}`,
    `【核心定义与定位】${active.roleDefinition}`,
    `【受众画像与文风口吻】${active.audienceAndTone}`,
    `【蝴蝶标本内容创作原则】\n${active.creationRules}`,
    `【类目合规底线】${active.complianceGuardrails}`,
    active.customInstructions?.trim()
      ? `【主理人补充指令】${active.customInstructions.trim()}`
      : "",
    `【当前任务指令】${taskDirective}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function formatHookBreakdownSummary(
  hook: ScreenshotHookBreakdown
): string {
  const parts: string[] = [];
  if (hook.extractedTitle) parts.push(`原帖标题：「${hook.extractedTitle}」`);
  if (hook.imageHook) parts.push(`画面钩子：${hook.imageHook}`);
  if (hook.titleHook) parts.push(`标题钩子：${hook.titleHook}`);
  if (hook.synergyLogic) parts.push(`图文配合点击逻辑：${hook.synergyLogic}`);
  if (hook.reusableFormula) parts.push(`可复用公式：${hook.reusableFormula}`);
  return parts.join(" ｜ ");
}

export function extractJsonObject<T>(raw: string): T {
  const text = (raw || "").trim();
  if (!text) {
    throw new Error("AI 返回内容为空，无法解析结果");
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    // continue
  }

  const fencedMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    try {
      return JSON.parse(fencedMatch[1].trim()) as T;
    } catch {
      // continue
    }
  }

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

async function defaultGeminiImageCaller(
  params: GeminiImageCallParams
): Promise<EditedImageResult> {
  const client = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      timeout: 180_000,
      ...(params.baseUrl ? { baseUrl: params.baseUrl } : {}),
    },
  });

  const responseFormat =
    params.aspectRatio && params.aspectRatio !== "keep"
      ? {
          type: "image" as const,
          aspect_ratio: params.aspectRatio,
          image_size: "2K" as const,
        }
      : undefined;

  const interaction = (await client.interactions.create({
    model: params.model,
    input: [
      { type: "text" as const, text: params.prompt },
      {
        type: "image" as const,
        data: params.image.base64,
        mime_type: params.image.mimeType as
          | "image/jpeg"
          | "image/png"
          | "image/webp",
      },
    ],
    ...(responseFormat ? { response_format: responseFormat } : {}),
  } as Parameters<typeof client.interactions.create>[0])) as {
    output_image?: { data?: string; mime_type?: string } | null;
    output_text?: string | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  };

  let imgData = interaction.output_image?.data || "";
  let imgMime = interaction.output_image?.mime_type || "image/png";

  if (!imgData && Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
      for (const item of step.content) {
        if (item.type === "image" && item.data) {
          imgData = item.data;
          imgMime = item.mime_type || "image/png";
        }
      }
    }
  }

  if (!imgData) {
    throw new Error(
      `图片模型（${params.model}）未返回调整后的图片，请检查调整要求或确认所选模型支持图片编辑（推荐 gemini-nano-banana-2.1）。`
    );
  }

  return {
    base64: imgData,
    mimeType: imgMime,
    modelUsed: params.model,
    aiNote: (interaction.output_text || "").trim(),
  };
}

function normalizeHookBreakdown(
  raw?: Partial<ScreenshotHookBreakdown> | null,
  fallbackTitle?: string
): ScreenshotHookBreakdown {
  return {
    extractedTitle: (raw?.extractedTitle || fallbackTitle || "").trim(),
    imageHook: (raw?.imageHook || "").trim(),
    titleHook: (raw?.titleHook || "").trim(),
    synergyLogic: (raw?.synergyLogic || "").trim(),
    reusableFormula: (raw?.reusableFormula || "").trim(),
  };
}

function normalizeTitleOptions(
  rawOptions?: Array<Partial<ImitatedTitleOption> | string> | null,
  rawTitles?: string[] | null
): { titleOptions: ImitatedTitleOption[]; titles: string[] } {
  const options: ImitatedTitleOption[] = [];
  if (Array.isArray(rawOptions)) {
    for (const item of rawOptions) {
      if (typeof item === "string") {
        const clean = item.trim();
        if (clean) {
          options.push({ title: clean, angle: "勾子仿写", hookMatch: "" });
        }
      } else if (item && item.title?.trim()) {
        options.push({
          title: item.title.trim(),
          angle: (item.angle || "勾子仿写").trim(),
          hookMatch: (item.hookMatch || "").trim(),
        });
      }
    }
  }
  if (options.length === 0 && Array.isArray(rawTitles)) {
    for (const t of rawTitles) {
      const clean = String(t || "").trim();
      if (clean) {
        options.push({ title: clean, angle: "勾子仿写", hookMatch: "" });
      }
    }
  }
  const sliced = options.slice(0, 5);
  return {
    titleOptions: sliced,
    titles: sliced.map((o) => o.title),
  };
}

function aspectRatioToOpenAISize(aspectRatio?: PhotoAspectRatio): string | undefined {
  switch (aspectRatio) {
    case "1:1":
      return "1024x1024";
    case "3:4":
    case "4:5":
      return "1024x1536";
    case "16:9":
      return "1536x1024";
    default:
      return undefined;
  }
}

export function createAIEngine(deps?: {
  geminiCall?: GeminiCaller;
  geminiImageCall?: GeminiImageCaller;
  fetchFn?: typeof fetch;
}) {
  const geminiCall = deps?.geminiCall ?? defaultGeminiCaller;
  const geminiImageCall = deps?.geminiImageCall ?? defaultGeminiImageCaller;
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

  /**
   * Stage 1 + 2 of Screenshot Imitation:
   * Dissect the "title + image" synergy click-hook logic from reference screenshot(s),
   * then imitate 4 butterfly specimen titles that strictly inherit that click-hook logic.
   */
  async function analyzeScreenshotAndImitateTitles(params: {
    images: InlineImageInput[];
    originalTitle?: string;
    directionNote?: string;
    agent: AgentDefinition;
    config: ResolvedAIConfig;
  }): Promise<ScreenshotHookAndTitlesResult> {
    if (!params.images.length) {
      throw new Error("请至少上传 1 张平台参考帖截图");
    }

    const schema = {
      type: "object",
      properties: {
        hookBreakdown: {
          type: "object",
          properties: {
            extractedTitle: {
              type: "string",
              description: "从参考截图中识别出的原帖标题（若用户已补充则结合修正）",
            },
            imageHook: {
              type: "string",
              description: "封面/截图画面的视觉钩子（光影、构图、主体反差、细节张力或贴片文字）",
            },
            titleHook: {
              type: "string",
              description: "原帖标题的文字钩子（好奇缺口、悬念反差、人群痛点或身份情绪触发点）",
            },
            synergyLogic: {
              type: "string",
              description: "标题与画面是如何相互配合、制造信息差或情绪共振，让用户忍不住点击进入帖子的核心勾子逻辑",
            },
            reusableFormula: {
              type: "string",
              description: "一句话提炼可复用到蝴蝶标本的「图 + 标题」点击钩子公式",
            },
          },
          required: [
            "extractedTitle",
            "imageHook",
            "titleHook",
            "synergyLogic",
            "reusableFormula",
          ],
        },
        titleOptions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: {
                type: "string",
                description: "严格套用上述勾子逻辑仿写的蝴蝶标本小红书标题（≤20字）",
              },
              angle: {
                type: "string",
                description: "切入角度短标签（如：悬念反差、光影氛围、小众礼赠、博物奇观）",
              },
              hookMatch: {
                type: "string",
                description: "简短说明这条仿写标题是如何复用原帖「图+标题」点击勾子、又该配怎样的标本画面",
              },
            },
            required: ["title", "angle", "hookMatch"],
          },
        },
      },
      required: ["hookBreakdown", "titleOptions"],
    };

    const systemInstruction = buildAgentSystemInstruction(
      params.agent,
      "你的核心任务是：1）精准拆解上传参考帖截图中「标题 + 配图」配合吸引用户点击进入的勾子逻辑；2）严格套用这套点击勾子逻辑，为蝴蝶标本类目仿写 4 个高点击率小红书标题（每个 ≤20 字）。请严格输出合法 JSON 对象。"
    );

    const prompt = [
      "请仔细观察上传的平台参考帖截图（封面画面、视觉焦点与帖子标题），按以下两步输出深度拆解与仿写：",
      "【第一步：拆解「标题 + 图」配合吸引点击的勾子逻辑】重点剖析画面抓眼点、标题诱饵点，以及「图和标题怎么打配合」才让刷到的人忍不住点进帖子。",
      "【第二步：套用勾子逻辑仿写 4 个蝴蝶标本标题】不要生硬照搬原词，而是保留原帖让人想点进来的心理机制，迁移成蝴蝶标本（如蓝闪蝶结构色、实木立体标本框、桌面/书房美学、不凋谢的高级礼赠等）的高点击标题，每条控制在 20 字以内。",
      params.originalTitle?.trim()
        ? `【运营者补充的原帖标题】${params.originalTitle.trim()}`
        : "【原帖标题】请直接从上传截图中识别提取",
      params.directionNote?.trim()
        ? `【本次运营补充侧重】${params.directionNote.trim()}`
        : "",
      "请直接输出严格 JSON：{ hookBreakdown: { extractedTitle, imageHook, titleHook, synergyLogic, reusableFormula }, titleOptions: [{ title, angle, hookMatch }] }。",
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

    const parsed = extractJsonObject<{
      hookBreakdown?: Partial<ScreenshotHookBreakdown>;
      titleOptions?: Array<Partial<ImitatedTitleOption> | string>;
      titles?: string[];
    }>(raw);

    const hookBreakdown = normalizeHookBreakdown(
      parsed.hookBreakdown,
      params.originalTitle
    );
    const { titleOptions, titles } = normalizeTitleOptions(
      parsed.titleOptions,
      parsed.titles
    );

    return {
      hookBreakdown,
      referenceAnalysis: formatHookBreakdownSummary(hookBreakdown),
      titleOptions,
      titles,
    };
  }

  /**
   * Stage 3 of Screenshot Imitation:
   * Given the chosen/edited imitated title and the hook breakdown,
   * expand into full Xiaohongshu body copy, hashtags, and photo/cover pairing advice.
   */
  async function expandCopyFromTitle(params: {
    selectedTitle: string;
    hookBreakdown?: ScreenshotHookBreakdown | null;
    referenceAnalysis?: string;
    images?: InlineImageInput[];
    directionNote?: string;
    agent: AgentDefinition;
    config: ResolvedAIConfig;
  }): Promise<ScreenshotCopyExpansionResult> {
    if (!params.selectedTitle.trim()) {
      throw new Error("请先选定或输入一个仿写标题，再扩展正文文案");
    }

    const schema = {
      type: "object",
      properties: {
        body: {
          type: "string",
          description:
            "紧扣选定标题与点击勾子逻辑扩展的完整小红书种草正文：首段立刻承接标题悬念不跑题，分段留白清晰，文末自然注明人工繁育合规来源",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "6个精准小红书话题标签（不带#号前缀）",
        },
        coverSuggestion: {
          type: "string",
          description:
            "如何用我们自己的蝴蝶标本实拍图配合这个选定标题，最大化点击率（构图、光线、修图微调要点）",
        },
        altTitles: {
          type: "array",
          items: { type: "string" },
          description: "2个可搭配测试的同角度微调备选标题（≤20字）",
        },
      },
      required: ["body", "tags", "coverSuggestion"],
    };

    const hookContext = params.hookBreakdown
      ? formatHookBreakdownSummary(params.hookBreakdown)
      : params.referenceAnalysis || "";

    const systemInstruction = buildAgentSystemInstruction(
      params.agent,
      "你的当前任务是：依据运营者已选定的蝴蝶标本仿写标题与前置拆解出的「图+标题」点击勾子逻辑，继而扩展撰写完整的小红书种草正文、话题标签与实拍配图配合建议。首段必须顺畅承接标题钩子，避免割裂或标题党。严格输出合法 JSON。"
    );

    const prompt = [
      `【已选定的仿写主标题】${params.selectedTitle.trim()}`,
      hookContext ? `【已拆解的图文点击勾子逻辑】\n${hookContext}` : "",
      params.directionNote?.trim()
        ? `【运营者补充方向】${params.directionNote.trim()}`
        : "",
      "请围绕上述主标题，继而扩展一篇高留存、高转化的蝴蝶标本小红书完整文案：",
      "1. 开头两行必须承接用户因为「封面图 + 标题」点进来时的好奇心或情绪预期；",
      "2. 中段用真实光影、家居/桌面氛围、物理结构色细节或送礼瞬间建立向往感与价值感；",
      "3. 结尾轻互动引导收藏/评论，并温和自然地注明「正规人工繁育、非国家保护野生动物」合规说明；",
      "4. 给出 6 个不带 # 的小红书精准话题标签，以及配合该标题的实拍图修图/构图建议。",
      "请直接输出严格 JSON：{ body, tags, coverSuggestion, altTitles }。",
    ]
      .filter(Boolean)
      .join("\n\n");

    const hasImages = Boolean(params.images && params.images.length > 0);
    const raw = await invokeLLM({
      config: params.config,
      mode: hasImages ? "vision" : "text",
      systemInstruction,
      prompt,
      images: params.images,
      jsonSchema: schema,
    });

    const parsed = extractJsonObject<{
      body?: string;
      tags?: string[];
      coverSuggestion?: string;
      altTitles?: string[];
    }>(raw);

    return {
      body: (parsed.body || "").trim(),
      tags: Array.isArray(parsed.tags)
        ? parsed.tags.map((t) => String(t).replace(/^#+/, "").trim()).filter(Boolean)
        : [],
      coverSuggestion: (parsed.coverSuggestion || "").trim(),
      altTitles: Array.isArray(parsed.altTitles)
        ? parsed.altTitles.map((t) => String(t).trim()).filter(Boolean)
        : [],
    };
  }

  /**
   * Full 3-stage Screenshot Imitation in one call:
   * 1. Dissect title + image click-hook synergy -> 2. Imitate titles -> 3. Expand full copy.
   */
  async function generateFromScreenshots(params: {
    images: InlineImageInput[];
    originalTitle?: string;
    directionNote?: string;
    agent: AgentDefinition;
    config: ResolvedAIConfig;
  }): Promise<ScreenshotGenerationResult> {
    if (!params.images.length) {
      throw new Error("请至少上传 1 张小红书参考帖截图");
    }

    const schema = {
      type: "object",
      properties: {
        hookBreakdown: {
          type: "object",
          properties: {
            extractedTitle: { type: "string" },
            imageHook: { type: "string" },
            titleHook: { type: "string" },
            synergyLogic: { type: "string" },
            reusableFormula: { type: "string" },
          },
          required: [
            "extractedTitle",
            "imageHook",
            "titleHook",
            "synergyLogic",
            "reusableFormula",
          ],
        },
        titleOptions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              angle: { type: "string" },
              hookMatch: { type: "string" },
            },
            required: ["title", "angle", "hookMatch"],
          },
        },
        body: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        coverSuggestion: { type: "string" },
      },
      required: [
        "hookBreakdown",
        "titleOptions",
        "body",
        "tags",
        "coverSuggestion",
      ],
    };

    const systemInstruction = buildAgentSystemInstruction(
      params.agent,
      "你的核心任务是严格按照三步法完成小红书平台截图仿写：第一步拆解原帖「标题 + 图」配合吸引点击的勾子逻辑（hookBreakdown）；第二步严格复用该勾子逻辑仿写 4 个蝴蝶标本标题（titleOptions，均≤20字）；第三步围绕第 1 个仿写主标题继而扩展完整小红书种草正文（body）、6个不带#话题标签（tags）及配图调整建议（coverSuggestion）。严格输出合法 JSON 对象。"
    );

    const prompt = [
      "请观察上传的参考帖子截图，依次完成以下三步：",
      "1.【拆解图文点击勾子逻辑】识别原帖标题，剖析封面画面钩子、标题钩子，以及图与标题如何配合勾起用户点击欲，并提炼可复用公式；",
      "2.【仿写蝴蝶标本标题】严格复用上述勾子机制，输出 4 个不同切入角度的蝴蝶标本标题（每条 ≤20 字，附角度标签与勾子对应说明）；",
      "3.【继而扩展完整文案】紧扣第 1 条仿写主标题，扩展撰写首段立刻承接悬念、中段充满光影/情绪/礼赠场景、文末自带人工繁育合规说明的完整小红书正文与标签。",
      params.originalTitle?.trim()
        ? `【运营者补充的原帖标题】${params.originalTitle.trim()}`
        : "",
      params.directionNote?.trim()
        ? `【本次运营补充侧重】${params.directionNote.trim()}`
        : "",
      "请直接输出严格 JSON。",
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

    const parsed = extractJsonObject<{
      hookBreakdown?: Partial<ScreenshotHookBreakdown>;
      referenceAnalysis?: string;
      titleOptions?: Array<Partial<ImitatedTitleOption> | string>;
      titles?: string[];
      body?: string;
      tags?: string[];
      coverSuggestion?: string;
    }>(raw);

    const hookBreakdown = normalizeHookBreakdown(
      parsed.hookBreakdown,
      params.originalTitle
    );
    const { titleOptions, titles } = normalizeTitleOptions(
      parsed.titleOptions,
      parsed.titles
    );
    const referenceAnalysis =
      formatHookBreakdownSummary(hookBreakdown) ||
      (parsed.referenceAnalysis || "").trim();

    return {
      hookBreakdown,
      referenceAnalysis,
      titleOptions,
      titles,
      altTitles: titles.slice(1),
      body: (parsed.body || "").trim(),
      tags: Array.isArray(parsed.tags)
        ? parsed.tags.map((t) => String(t).replace(/^#+/, "").trim()).filter(Boolean)
        : [],
      coverSuggestion: (parsed.coverSuggestion || "").trim(),
    };
  }

  /**
   * Iterative AI Title Refinement:
   * Takes a generated/edited title + user's optimization instruction (+ optional hook logic & body)
   * and returns 4 refined butterfly specimen titles + a concise optimization rationale.
   */
  async function refineTitleWithAI(params: {
    currentTitle: string;
    instruction: string;
    hookBreakdown?: ScreenshotHookBreakdown | null;
    bodyContext?: string;
    agent: AgentDefinition;
    config: ResolvedAIConfig;
  }): Promise<{
    rationale: string;
    titleOptions: ImitatedTitleOption[];
    titles: string[];
  }> {
    const cleanTitle = params.currentTitle.trim();
    const cleanInstruction = params.instruction.trim();
    if (!cleanTitle) {
      throw new Error("请先生成或输入一个标题，再让 AI 继续优化");
    }
    if (!cleanInstruction) {
      throw new Error("请输入您希望 AI 如何修改优化标题的要求");
    }

    const schema = {
      type: "object",
      properties: {
        rationale: {
          type: "string",
          description: "用一句话简明说明本轮按要求优化了标题的哪处钩子或表达",
        },
        titleOptions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: {
                type: "string",
                description: "优化后的蝴蝶标本小红书标题（≤20字）",
              },
              angle: {
                type: "string",
                description: "2–4字简短角度标签（如：悬念升级、真人感、礼赠心智、极简金句）",
              },
              hookMatch: {
                type: "string",
                description: "简短说明这条优化标题的亮点或点击钩子强化点",
              },
            },
            required: ["title", "angle", "hookMatch"],
          },
        },
      },
      required: ["rationale", "titleOptions"],
    };

    const hookContext = params.hookBreakdown
      ? formatHookBreakdownSummary(params.hookBreakdown)
      : "";

    const systemInstruction = buildAgentSystemInstruction(
      params.agent,
      "你的当前任务是：基于运营者已有的蝴蝶标本小红书标题与具体修改意见，继续迭代优化，输出 4 个更贴合要求、更具点击欲的精选标题（每条严格控制在 20 字以内，杜绝极限违禁词）。严格输出合法 JSON。"
    );

    const prompt = [
      `【当前待优化标题】${cleanTitle}`,
      `【运营者的修改优化要求】${cleanInstruction}`,
      hookContext ? `【需保留呼应的图文点击勾子逻辑】\n${hookContext}` : "",
      params.bodyContext?.trim()
        ? `【当前正文参考（供保持一致）】\n${params.bodyContext.trim().slice(0, 420)}`
        : "",
      "请严格按运营者的修改要求，输出 4 条不同微妙侧重的优化标题（≤20字）以及一句优化说明。请直接输出 JSON：{ rationale, titleOptions: [{ title, angle, hookMatch }] }。",
    ]
      .filter(Boolean)
      .join("\n\n");

    const raw = await invokeLLM({
      config: params.config,
      mode: "text",
      systemInstruction,
      prompt,
      jsonSchema: schema,
    });

    const parsed = extractJsonObject<{
      rationale?: string;
      titleOptions?: Array<Partial<ImitatedTitleOption> | string>;
      titles?: string[];
    }>(raw);

    const { titleOptions, titles } = normalizeTitleOptions(
      parsed.titleOptions,
      parsed.titles
    );

    return {
      rationale: (parsed.rationale || "已按您的要求完成标题迭代优化。").trim(),
      titleOptions,
      titles,
    };
  }

  /**
   * Real AI Image Editing for user-shot Butterfly Specimen photos.
   */
  async function editPostImage(params: {
    image: InlineImageInput;
    instruction: string;
    aspectRatio?: PhotoAspectRatio;
    agent: AgentDefinition;
    config: ResolvedAIConfig;
  }): Promise<EditedImageResult> {
    const cleanInstruction = params.instruction.trim();
    if (!cleanInstruction) {
      throw new Error("请输入具体的图片调整要求");
    }

    const fullPrompt = [
      `你正在作为「${params.agent.name}」的视觉修图师，负责优化运营者自己实拍的蝴蝶标本小红书帖子配图。`,
      `【运营者的具体调整要求】\n${cleanInstruction}`,
      "【修图约束】\n1. 忠实保留原图中真实蝴蝶标本的形态特征、翅脉结构与天然质感，不要把真实标本改歪或变成虚假卡通风；\n2. 精准执行运营者提出的背景、光线、构图、去杂物、色调或氛围感调整；\n3. 输出自然高级、具有小红书高审美家居/博物实拍质感的成图，不要添加乱码文字或多余水印。",
    ].join("\n\n");

    if (params.config.provider === "gemini") {
      return geminiImageCall({
        apiKey: params.config.apiKey,
        baseUrl: params.config.baseUrl || undefined,
        model: params.config.imageModel,
        prompt: fullPrompt,
        image: params.image,
        aspectRatio: params.aspectRatio || "keep",
      });
    }

    // OpenAI-compatible /images/edits endpoint
    const form = new FormData();
    form.append("model", params.config.imageModel);
    form.append("prompt", fullPrompt);
    const size = aspectRatioToOpenAISize(params.aspectRatio);
    if (size) {
      form.append("size", size);
    }

    const ext =
      params.image.mimeType === "image/png"
        ? "png"
        : params.image.mimeType === "image/webp"
        ? "webp"
        : "jpg";
    const blob = new Blob([Buffer.from(params.image.base64, "base64")], {
      type: params.image.mimeType || "image/jpeg",
    });
    form.append("image", blob, `specimen-photo.${ext}`);

    const res = await fetchFn(`${params.config.baseUrl}/images/edits`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.config.apiKey}`,
      },
      body: form,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `自定义 AI 修图接口请求失败 (HTTP ${res.status})：${errText.slice(
          0,
          160
        )}。若当前第三方接口不支持 /images/edits，可在「AI 接口设置」切换到 Gemini（推荐 gemini-nano-banana-2.1）进行实拍配图调整。`
      );
    }

    const payload = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>;
    };
    const first = payload.data?.[0];
    if (first?.b64_json) {
      return {
        base64: first.b64_json,
        mimeType: "image/png",
        modelUsed: params.config.imageModel,
        aiNote: first.revised_prompt || "",
      };
    }
    if (first?.url) {
      const imgRes = await fetchFn(first.url);
      if (!imgRes.ok) {
        throw new Error("获取修图结果 URL 失败");
      }
      const arr = await imgRes.arrayBuffer();
      const mime = imgRes.headers.get("content-type") || "image/png";
      return {
        base64: Buffer.from(arr).toString("base64"),
        mimeType: mime.split(";")[0].trim(),
        modelUsed: params.config.imageModel,
        aiNote: first.revised_prompt || "",
      };
    }

    throw new Error("自定义修图接口未返回有效图片数据（b64_json 或 url）");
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
    agent: AgentDefinition;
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
      `【当前主标题】${params.draftTitle}`,
      `【当前完整正文】\n${params.draftBody}`,
      params.selectedText?.trim()
        ? `【仅需针对以下选中片段输出替换文本到 rewrittenText】\n${params.selectedText.trim()}`
        : "【请将改写后的完整正文输出到 rewrittenText；若是换标题任务，请同时在 titles 数组输出4个新标题】",
      '请直接输出 JSON：{ "titles": [...], "rewrittenText": "..." }',
    ].join("\n\n");

    const raw = await invokeLLM({
      config: params.config,
      mode: "text",
      systemInstruction: buildAgentSystemInstruction(
        params.agent,
        "担任蝴蝶标本小红书文案精修编辑，严格按改写要求润色并输出 JSON。"
      ),
      prompt,
      jsonSchema: schema,
    });

    return extractJsonObject<{ titles?: string[]; rewrittenText: string }>(raw);
  }

  async function filterProductHotspotCandidates(params: {
    candidates: RawHotspotCandidate[];
    limit: number;
    agent?: AgentDefinition;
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
      '请输出 JSON：{ "selections": [{ "index": 候选编号数字, "industryTag": "所属产品行业如香薰家居", "promotedProduct": "核心被推销产品名", "reason": "入选理由" }] }',
    ].join("\n\n");

    const raw = await invokeLLM({
      config: params.config,
      mode: "text",
      systemInstruction: buildAgentSystemInstruction(
        params.agent,
        "你是严苛的跨行业消费品带货案例筛选官，零容忍泛娱乐内容，严格输出 JSON。"
      ),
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
    agent: AgentDefinition;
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
      systemInstruction: buildAgentSystemInstruction(
        params.agent,
        "担任跨行业卖货逻辑拆解专家与蝴蝶标本小红书文案主笔，逐条回答问题库并输出可迁移文案，严格输出 JSON。"
      ),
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
    linkedHotspot: HotspotItem | null;
    currentPost: StructuredPostDraft | null;
    agent: AgentDefinition;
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
        (m) => `${m.role === "user" ? "运营者" : params.agent.name}：${m.content}`
      )
      .join("\n");

    const prompt = [
      params.linkedHotspot
        ? `【当前借鉴的跨界卖货逻辑案例】行业：${params.linkedHotspot.industryTag} | 产品：${params.linkedHotspot.promotedProduct} | 卖货公式：${params.linkedHotspot.sellingFormula}`
        : "",
      params.currentPost
        ? `【右侧画布当前帖子草稿】\n标题：${params.currentPost.title}\n正文：${params.currentPost.body}\n标签：${params.currentPost.tags.join(", ")}`
        : "【右侧画布当前尚无成稿，若用户提出了构思或要求写帖，请直接同步生成完整帖子到 updatedPost】",
      historyText ? `【近期对话上下文】\n${historyText}` : "",
      `【运营者最新想法/指令】\n${params.userText}`,
      '请输出 JSON：{ "reply": "给用户的对话回复", "shouldUpdatePost": true或false, "updatedPost": { "title": "主标题", "altTitles": ["备选标题1", "备选标题2"], "body": "分段小红书正文（含人工繁育合规说明）", "tags": ["标签1", "标签2"], "coverSuggestion": "配图建议" } }。只要用户的想法足以生成或调整帖子，都请把最新完整成稿填入 updatedPost。',
    ]
      .filter(Boolean)
      .join("\n\n");

    const hasImages = Boolean(params.images && params.images.length > 0);

    const raw = await invokeLLM({
      config: params.config,
      mode: hasImages ? "vision" : "text",
      systemInstruction: buildAgentSystemInstruction(
        params.agent,
        "在灵感共创对话室中与运营者实时碰撞想法，将零散构思迅速落地为高审美、高转化的蝴蝶标本小红书帖子。严格输出 JSON。"
      ),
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
    analyzeScreenshotAndImitateTitles,
    expandCopyFromTitle,
    generateFromScreenshots,
    refineTitleWithAI,
    editPostImage,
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
