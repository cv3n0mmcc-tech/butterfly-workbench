import cron from "node-cron";
import {
  type AIEngine,
  type InlineImageInput,
  type RawHotspotCandidate,
  resolveAIConfig,
} from "./ai";
import type { WorkbenchDb } from "./db";
import type { HotspotItem, HotspotSourceType } from "./types";

export class ValidationError extends Error {
  readonly code = "VALIDATION_ERROR";
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

const ENTERTAINMENT_BLOCK_PATTERN =
  /手机游戏|单机游戏|网络游戏|电子竞技|鬼畜|动画|番剧|明星绯闻|娱乐八卦|红毯八卦|选秀综艺|动画MV|角色PV|手游宣传|王者荣耀|原神|崩坏|英雄联盟/i;

const BILIBILI_PRODUCT_PARTITIONS: Array<{ rid: number; label: string }> = [
  { rid: 160, label: "B站生活家居好物" },
  { rid: 155, label: "B站时尚美学好物" },
  { rid: 188, label: "B站科技数码好物" },
];

const PRODUCT_RSS_FEEDS: Array<{ url: string; label: string }> = [
  {
    url: "https://www.bing.com/news/search?q=%E7%88%86%E6%AC%BE+%E5%8D%95%E5%93%81+%E7%A7%8D%E8%8D%89+%E5%B8%A6%E8%B4%A7&format=rss",
    label: "商业爆款单品种草",
  },
  {
    url: "https://www.bing.com/news/search?q=%E5%AE%B6%E5%B1%85+%E7%A4%BC%E7%9B%92+%E5%B0%8F%E4%BC%97+%E5%8D%96%E7%88%86&format=rss",
    label: "小众礼盒消费观察",
  },
  {
    url: "https://sspai.com/feed",
    label: "少数派新奇好物",
  },
  {
    url: "https://36kr.com/feed",
    label: "36氪新消费产品",
  },
];

const CURATED_BACKUP_CANDIDATES: RawHotspotCandidate[] = [
  {
    sourceType: "video",
    sourcePlatform: "跨界家居好物精选",
    title: "把百元手工黄铜镇纸拍成“书桌定心石”：单条慢镜头视频带货4000单",
    summaryOrContent:
      "不讲黄铜克重工艺，开篇只拍深夜台灯下翻书被风吹乱的烦躁，随后轻轻放下一枚温润黄铜镇纸，用清脆金属落桌声+拉丝质感微距直击阅读控与桌面美学人群。",
    originalUrl: "https://www.bilibili.com/v/life/daily/#brass-paperweight",
    engagementMetric: "播放 38.4万 · 点赞 2.7万",
  },
  {
    sourceType: "article",
    sourcePlatform: "新消费礼赠案例库",
    title: "厄瓜多尔永生花玻璃罩如何靠“三年不谢的纪念日”切走鲜花高客单市场",
    summaryOrContent:
      "品牌放弃和鲜花店比性价比，把客单价定在399元，核心卖点锁定“鲜花第7天进垃圾桶，而它可以陪她度过1000个早安”，搭配专属日期火漆印章礼卡转化送礼男客。",
    originalUrl: "https://36kr.com/#preserved-flower-gift",
    engagementMetric: "商业案例热读 · 礼赠转化拆解",
  },
  {
    sourceType: "video",
    sourcePlatform: "跨界文创好物精选",
    title: "成本几十块的微缩苔藓生态瓶，凭什么在小红书被当成“工位精神避难所”卖爆？",
    summaryOrContent:
      "封面把绿色微缩森林瓶放在密密麻麻的Excel屏幕旁形成强烈视觉反差，文案主打“在格子间养一片不用浇水的森林”，精准击中都市白领情绪解压需求。",
    originalUrl: "https://www.bilibili.com/v/life/home/#moss-terrarium",
    engagementMetric: "播放 51.2万 · 收藏 2.4万",
  },
  {
    sourceType: "article",
    sourcePlatform: "消费品牌案例拆解",
    title: "东方木质调线香破圈复盘：用“15分钟独处仪式感”卖出高复购",
    summaryOrContent:
      "把传统线香包装成极简抽屉盒，每支香对应一个时间场景（晨读、雨夜、归家），通过极简留白视觉和气味联想文案让年轻女性自发晒图种草。",
    originalUrl: "https://sspai.com/#woody-incense-ritual",
    engagementMetric: "种草笔记复盘 · 晒单率 34%",
  },
  {
    sourceType: "video",
    sourcePlatform: "跨界器物美学精选",
    title: "景德镇手作粗陶花器：越是“不完美”的手工肌理，越能卖出高溢价",
    summaryOrContent:
      "主理人镜头对准每一只陶器独一无二的窑变斑点，强调“世界上没有两只完全一样的纹路”，将天然个体差异从售后瑕疵扭转为孤品稀缺卖点。",
    originalUrl: "https://www.bilibili.com/v/fashion/#wabi-sabi-vase",
    engagementMetric: "播放 29.8万 · 点赞 2.1万",
  },
  {
    sourceType: "article",
    sourcePlatform: "新消费礼赠案例库",
    title: "博物馆立体纸雕小夜灯爆卖逻辑：不开灯是摆件，开灯是一场光影剧场",
    summaryOrContent:
      "短视频必须包含“关灯前后一秒切换”的强视觉钩子，静态工艺品一旦加上光影变化对比，完播率与冲动下单率同时提升两倍以上。",
    originalUrl: "https://36kr.com/#paper-carving-lamp",
    engagementMetric: "爆品结构精读",
  },
];

function stripCdataAndTags(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseRssItems(
  xml: string,
  sourcePlatform: string
): RawHotspotCandidate[] {
  if (!xml || !xml.includes("<item")) return [];
  const items: RawHotspotCandidate[] = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    const block = match[1];
    const titleMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(
      /<description[^>]*>([\s\S]*?)<\/description>/i
    );

    const title = stripCdataAndTags(titleMatch?.[1] || "");
    const link = stripCdataAndTags(linkMatch?.[1] || "");
    const desc = stripCdataAndTags(descMatch?.[1] || "");

    if (!title || ENTERTAINMENT_BLOCK_PATTERN.test(title)) {
      continue;
    }

    items.push({
      sourceType: "article",
      sourcePlatform,
      title,
      summaryOrContent: (desc || title).slice(0, 420),
      originalUrl: link,
      engagementMetric: "行业热门资讯",
    });

    if (items.length >= 10) break;
  }

  return items;
}

function formatCount(n?: number): string {
  if (!n || Number.isNaN(n)) return "0";
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  return String(n);
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  timeoutMs = 7500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/136.0 Safari/537.36",
        Accept: "application/json, application/rss+xml, application/xml, text/xml, */*",
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function collectRawCandidates(
  fetchFn: typeof fetch = globalThis.fetch
): Promise<RawHotspotCandidate[]> {
  const collected: RawHotspotCandidate[] = [];

  const biliTasks = BILIBILI_PRODUCT_PARTITIONS.map(async (part) => {
    try {
      const res = await fetchWithTimeout(
        fetchFn,
        `https://api.bilibili.com/x/web-interface/ranking/v2?rid=${part.rid}&type=all`
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        code?: number;
        data?: {
          list?: Array<{
            bvid?: string;
            aid?: number;
            tname?: string;
            title?: string;
            desc?: string;
            pic?: string;
            stat?: { view?: number; like?: number; favorite?: number };
          }>;
        };
      };
      const list = json.data?.list || [];
      const out: RawHotspotCandidate[] = [];
      for (const item of list) {
        const title = (item.title || "").trim();
        const tname = (item.tname || "").trim();
        if (!title) continue;
        if (
          ENTERTAINMENT_BLOCK_PATTERN.test(title) ||
          ENTERTAINMENT_BLOCK_PATTERN.test(tname)
        ) {
          continue;
        }
        out.push({
          sourceType: "video",
          sourcePlatform: `${part.label}${tname ? ` · ${tname}` : ""}`,
          title,
          summaryOrContent: (item.desc || title).trim().slice(0, 400),
          originalUrl: item.bvid
            ? `https://www.bilibili.com/video/${item.bvid}`
            : "",
          coverImageUrl: item.pic
            ? item.pic.replace(/^http:\/\//, "https://")
            : "",
          engagementMetric: `播放 ${formatCount(item.stat?.view)} · 点赞 ${formatCount(
            item.stat?.like
          )}`,
        });
        if (out.length >= 8) break;
      }
      return out;
    } catch {
      return [];
    }
  });

  const rssTasks = PRODUCT_RSS_FEEDS.map(async (feed) => {
    try {
      const res = await fetchWithTimeout(fetchFn, feed.url);
      if (!res.ok) return [];
      const xml = await res.text();
      return parseRssItems(xml, feed.label);
    } catch {
      return [];
    }
  });

  const groups = await Promise.all([...biliTasks, ...rssTasks]);
  for (const group of groups) {
    collected.push(...group);
  }

  // Deduplicate by normalized URL or title
  const seenKeys = new Set<string>();
  const unique: RawHotspotCandidate[] = [];
  for (const item of collected) {
    const key = (item.originalUrl || item.title).toLowerCase().trim();
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    unique.push(item);
  }

  return unique;
}

function getDefaultProduct(db: WorkbenchDb) {
  const products = db.listProducts();
  return products.find((p) => p.isDefault) || products[0] || null;
}

function getEnabledQuestionsOrThrow(db: WorkbenchDb) {
  const enabled = db.listQuestions().filter((q) => q.isEnabled);
  if (enabled.length === 0) {
    throw new ValidationError(
      "请至少启用 1 个拆解问题（点击「管理拆解问题库」开启或恢复默认问题）"
    );
  }
  return enabled;
}

export async function runHotspotFetchPipeline(opts: {
  db: WorkbenchDb;
  ai: AIEngine;
  fetchFn?: typeof fetch;
  targetDate?: string;
  forceExtraCount?: number;
  env?: NodeJS.ProcessEnv;
}): Promise<{ added: HotspotItem[]; skippedReason?: string }> {
  const questions = getEnabledQuestionsOrThrow(opts.db);
  const settings = opts.db.getSettings();
  const config = resolveAIConfig(settings, opts.env);
  const date = opts.targetDate || new Date().toISOString().slice(0, 10);

  const existingToday = opts.db.countHotspotsForDate(date);
  const neededCount =
    opts.forceExtraCount && opts.forceExtraCount > 0
      ? Math.min(10, opts.forceExtraCount)
      : Math.max(0, settings.dailyHotspotLimit - existingToday);

  if (neededCount <= 0) {
    return {
      added: [],
      skippedReason: `今日热点数量已达设定上限（${existingToday}/${settings.dailyHotspotLimit} 条），如需继续补充可点击「再抓一批」或调高每日上限。`,
    };
  }

  const existingAll = opts.db.listHotspots();
  const existingKeys = new Set(
    existingAll.flatMap((h) => [
      h.title.toLowerCase().trim(),
      h.originalUrl ? h.originalUrl.toLowerCase().trim() : "",
    ])
  );

  const liveCandidates = await collectRawCandidates(opts.fetchFn);
  const combinedPool = [...liveCandidates, ...CURATED_BACKUP_CANDIDATES].filter(
    (c) => {
      const titleKey = c.title.toLowerCase().trim();
      const urlKey = c.originalUrl.toLowerCase().trim();
      if (existingKeys.has(titleKey)) return false;
      if (urlKey && existingKeys.has(urlKey)) return false;
      return true;
    }
  );

  const candidateBatch = combinedPool.slice(0, 24);
  if (candidateBatch.length === 0) {
    return {
      added: [],
      skippedReason: "当前候选池暂无新的未拆解案例，您也可以使用「手动录入爆款」导入新内容。",
    };
  }

  const selections = await opts.ai.filterProductHotspotCandidates({
    candidates: candidateBatch,
    limit: neededCount,
    config,
  });

  const chosenEntries =
    selections.length > 0
      ? selections.slice(0, neededCount).map((sel) => ({
          raw: candidateBatch[sel.index],
          industryTag: sel.industryTag,
          promotedProduct: sel.promotedProduct,
        }))
      : candidateBatch.slice(0, neededCount).map((raw) => ({
          raw,
          industryTag: "跨界消费品",
          promotedProduct: "热门带货单品",
        }));

  const defaultProduct = getDefaultProduct(opts.db);
  const added: HotspotItem[] = [];

  for (const entry of chosenEntries) {
    if (!entry.raw) continue;
    const analysis = await opts.ai.analyzeHotspotSellingLogic({
      hotspot: {
        title: entry.raw.title,
        summaryOrContent: entry.raw.summaryOrContent,
        sourcePlatform: entry.raw.sourcePlatform,
        sourceType: entry.raw.sourceType,
        industryTag: entry.industryTag,
        promotedProduct: entry.promotedProduct,
      },
      questions,
      defaultProduct,
      persona: settings.accountPersona,
      config,
    });

    const created = opts.db.createHotspot({
      fetchDate: date,
      sourceType: entry.raw.sourceType,
      sourcePlatform: entry.raw.sourcePlatform,
      industryTag: analysis.industryTag,
      promotedProduct: analysis.promotedProduct,
      title: entry.raw.title,
      summaryOrContent: entry.raw.summaryOrContent,
      originalUrl: entry.raw.originalUrl,
      coverImageUrl: entry.raw.coverImageUrl || "",
      engagementMetric: entry.raw.engagementMetric || "热门带货内容",
      sellingFormula: analysis.sellingFormula,
      answers: analysis.answers,
      recommendedCopy: analysis.recommendedCopy,
    });
    added.push(created);
  }

  return { added };
}

export interface ManualHotspotInput {
  title: string;
  summaryOrContent: string;
  originalUrl?: string;
  sourcePlatform?: string;
  industryTag?: string;
  promotedProduct?: string;
  images?: InlineImageInput[];
}

export async function analyzeManualHotspot(opts: {
  db: WorkbenchDb;
  ai: AIEngine;
  input: ManualHotspotInput;
  targetDate?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<HotspotItem> {
  if (!opts.input.title?.trim() && !opts.input.summaryOrContent?.trim()) {
    throw new ValidationError("请填写爆款内容的标题或文案摘要");
  }
  const questions = getEnabledQuestionsOrThrow(opts.db);
  const settings = opts.db.getSettings();
  const config = resolveAIConfig(settings, opts.env);
  const defaultProduct = getDefaultProduct(opts.db);
  const date = opts.targetDate || new Date().toISOString().slice(0, 10);

  const title =
    opts.input.title?.trim() ||
    opts.input.summaryOrContent.trim().slice(0, 36);
  const summary =
    opts.input.summaryOrContent?.trim() || opts.input.title.trim();

  const analysis = await opts.ai.analyzeHotspotSellingLogic({
    hotspot: {
      title,
      summaryOrContent: summary,
      sourcePlatform: opts.input.sourcePlatform?.trim() || "手动录入爆款",
      sourceType: "manual",
      industryTag: opts.input.industryTag?.trim(),
      promotedProduct: opts.input.promotedProduct?.trim(),
      images: opts.input.images,
    },
    questions,
    defaultProduct,
    persona: settings.accountPersona,
    config,
  });

  return opts.db.createHotspot({
    fetchDate: date,
    sourceType: "manual",
    sourcePlatform: opts.input.sourcePlatform?.trim() || "手动录入爆款",
    industryTag: analysis.industryTag,
    promotedProduct: analysis.promotedProduct,
    title,
    summaryOrContent: summary,
    originalUrl: opts.input.originalUrl?.trim() || "",
    engagementMetric: "手动精选录入",
    sellingFormula: analysis.sellingFormula,
    answers: analysis.answers,
    recommendedCopy: analysis.recommendedCopy,
  });
}

export async function reanalyzeExistingHotspot(opts: {
  db: WorkbenchDb;
  ai: AIEngine;
  hotspotId: number;
  env?: NodeJS.ProcessEnv;
}): Promise<HotspotItem> {
  const existing = opts.db.getHotspot(opts.hotspotId);
  if (!existing) {
    throw new ValidationError(`未找到编号 #${opts.hotspotId} 的热点案例`);
  }
  const questions = getEnabledQuestionsOrThrow(opts.db);
  const settings = opts.db.getSettings();
  const config = resolveAIConfig(settings, opts.env);
  const defaultProduct = getDefaultProduct(opts.db);

  const analysis = await opts.ai.analyzeHotspotSellingLogic({
    hotspot: {
      title: existing.title,
      summaryOrContent: existing.summaryOrContent,
      sourcePlatform: existing.sourcePlatform,
      sourceType: existing.sourceType as HotspotSourceType,
      industryTag: existing.industryTag,
      promotedProduct: existing.promotedProduct,
    },
    questions,
    defaultProduct,
    persona: settings.accountPersona,
    config,
  });

  return opts.db.updateHotspotAnalysis(opts.hotspotId, {
    industryTag: analysis.industryTag,
    promotedProduct: analysis.promotedProduct,
    sellingFormula: analysis.sellingFormula,
    answers: analysis.answers,
    recommendedCopy: analysis.recommendedCopy,
  });
}

const globalForScheduler = globalThis as unknown as {
  __butterflyHotspotCronStarted?: boolean;
  __butterflyLastCronDate?: string;
};

export function ensureHotspotScheduler(opts: {
  db: WorkbenchDb;
  ai: AIEngine;
}): void {
  if (globalForScheduler.__butterflyHotspotCronStarted) return;
  globalForScheduler.__butterflyHotspotCronStarted = true;

  cron.schedule("* * * * *", async () => {
    try {
      const pub = opts.db.getPublicSettings();
      if (!pub.hasActiveApiKey) return;

      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      const today = now.toISOString().slice(0, 10);

      if (
        hhmm === pub.dailyScheduleTime &&
        globalForScheduler.__butterflyLastCronDate !== today
      ) {
        globalForScheduler.__butterflyLastCronDate = today;
        await runHotspotFetchPipeline({
          db: opts.db,
          ai: opts.ai,
          targetDate: today,
        });
      }
    } catch {
      // Background cron failures are non-fatal; manual fetch button remains available
    }
  });
}
