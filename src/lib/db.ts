import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type {
  AgentDefinition,
  AnalysisQuestion,
  AppSettings,
  ChatMessage,
  ChatSession,
  DraftPost,
  DraftSourceModule,
  DraftStatus,
  FinishedPost,
  FinishedPostImage,
  FinishedPostSource,
  FinishedPostStatus,
  HotspotAnswer,
  HotspotItem,
  HotspotSourceType,
  PhotoAspectRatio,
  PhotoEditRecord,
  PostPhoto,
  PublicAppSettings,
  RecommendedCopy,
  StructuredPostDraft,
} from "./types";

export const DEFAULT_AGENT_DEFINITION: AgentDefinition = {
  name: "蝶语 · 蝴蝶标本内容创作 Agent",
  roleDefinition:
    "你是专精「蝴蝶标本」类目的小红书内容创作与视觉策划 Agent。你深谙高审美家居软装、小众礼赠与自然博物美学赛道，擅长先拆解爆款帖子「封面图 + 标题」配合吸引用户点击进入的勾子逻辑，再精准仿写蝴蝶标本标题并顺势扩展完整种草正文，同时具备跨行业卖货逻辑拆解与实拍配图优化指导能力。",
  audienceAndTone:
    "目标受众：注重书房/玄关居家美学、热爱自然博物奇观、寻找不撞款高质感礼物的年轻消费人群。表达风格：温润真诚、有光影与触感画面细节、克制高级；严禁廉价喊麦硬广腔（如家人们谁懂啊、买它、全网最低），习惯短句分段搭配克制高级 Emoji。",
  creationRules:
    "1. 截图仿写必须先拆透「画面元素 + 标题文字」如何制造信息差、审美反差或情绪共振来勾起点击，再严格套用该勾子仿写标题，最后正文第一段必须立刻承接选定标题的悬念与承诺；\n2. 卖点表达突出场景氛围、情绪疗愈与独特故事感（如天然物理结构色随光变色、不会凋谢的自然艺术品、拉丁学名黄铜铭牌仪式感），避免枯燥参数堆砌；\n3. 借鉴跨行业热点时只提炼底层推销逻辑，自然落地到蝴蝶标本的真实自用与送礼场景。",
  complianceGuardrails:
    "所有蝴蝶标本均源自正规人工繁育农场，非国家重点保护野生动物，需在正文末尾温和自然地注明来源合规；严禁出现「野生捕捉/珍稀保护动物/全网最低/100%/第一/最顶级」等小红书极限违禁词与私下导流词。",
  customInstructions:
    "主营方向包含大蓝闪蝶胡桃木实木立体框、多蝶博物陈列礼盒、双面悬浮亚克力桌面摆台等自然美学标本。鼓励结合晨光/百叶窗光影、胡桃木质感、拆盒礼赠瞬间来增强画面代入感。",
};

const DEFAULT_SETTINGS: AppSettings = {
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

const DEFAULT_QUESTIONS: Array<{
  labelCode: string;
  questionText: string;
  promptHint: string;
}> = [
  {
    labelCode: "a",
    questionText: "用户为什么想点进来？",
    promptHint: "拆解封面构图/标题前10个字/视频前3秒的视觉反差、好奇缺口或精准人群钩子",
  },
  {
    labelCode: "b",
    questionText: "用户为什么能看完？",
    promptHint: "拆解叙事留存节奏、情绪递进、审美沉浸感或干货信息密度，为什么没有中途划走",
  },
  {
    labelCode: "c",
    questionText: "用户为什么想买我推销的东西？",
    promptHint: "拆解非刚需产品是如何建立价值锚点、代入送礼/自用场景、打消顾虑并完成下单临门一脚的",
  },
];

export function maskSecret(secret: string): string {
  const trimmed = (secret || "").trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function indexToLabelCode(index: number): string {
  if (index < 26) {
    return String.fromCharCode(97 + index);
  }
  return `q${index + 1}`;
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function normalizeAgentDefinition(
  input?: Partial<AgentDefinition> | null,
  fallbackPersona?: string
): AgentDefinition {
  const src = input || {};
  return {
    name: (src.name || "").trim() || DEFAULT_AGENT_DEFINITION.name,
    roleDefinition:
      (src.roleDefinition || "").trim() ||
      DEFAULT_AGENT_DEFINITION.roleDefinition,
    audienceAndTone:
      (src.audienceAndTone || "").trim() ||
      (fallbackPersona || "").trim() ||
      DEFAULT_AGENT_DEFINITION.audienceAndTone,
    creationRules:
      (src.creationRules || "").trim() || DEFAULT_AGENT_DEFINITION.creationRules,
    complianceGuardrails:
      (src.complianceGuardrails || "").trim() ||
      DEFAULT_AGENT_DEFINITION.complianceGuardrails,
    customInstructions:
      src.customInstructions !== undefined
        ? src.customInstructions.trim()
        : DEFAULT_AGENT_DEFINITION.customInstructions,
  };
}

export interface CreateQuestionInput {
  questionText: string;
  promptHint?: string;
  isEnabled?: boolean;
}

export interface CreateHotspotInput {
  fetchDate: string;
  sourceType: HotspotSourceType;
  sourcePlatform: string;
  industryTag: string;
  promotedProduct: string;
  title: string;
  summaryOrContent: string;
  originalUrl?: string;
  coverImageUrl?: string;
  engagementMetric?: string;
  sellingFormula: string;
  answers: HotspotAnswer[];
  recommendedCopy: RecommendedCopy;
}

export interface CreateDraftInput {
  sourceModule: DraftSourceModule;
  sourceRefId?: number | null;
  selectedTitle: string;
  alternativeTitles?: string[];
  body: string;
  tags?: string[];
  coverSuggestion?: string;
  referenceImages?: string[];
  referenceAnalysis?: string;
  status?: DraftStatus;
}

export interface CreateFinishedPostInput {
  sourceModule: FinishedPostSource;
  sourceDraftId?: number | null;
  title: string;
  body: string;
  tags?: string[];
  images?: FinishedPostImage[];
  publishStatus?: FinishedPostStatus;
  notes?: string;
}

export interface CreatePhotoInput {
  title: string;
  originalUrl: string;
  mimeType: string;
  notes?: string;
}

export interface AddPhotoEditInput {
  photoId: number;
  instruction: string;
  sourceUrl: string;
  resultUrl: string;
  modelUsed: string;
  aspectRatio: PhotoAspectRatio;
  aiNote?: string;
}

export function createWorkbenchDb(customDbPath?: string) {
  const resolvedPath =
    customDbPath || path.join(process.cwd(), "data", "workbench.db");
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const sqlite = new Database(resolvedPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS post_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      original_url TEXT NOT NULL,
      current_url TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS photo_edits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      photo_id INTEGER NOT NULL REFERENCES post_photos(id) ON DELETE CASCADE,
      instruction TEXT NOT NULL,
      source_url TEXT NOT NULL,
      result_url TEXT NOT NULL,
      model_used TEXT NOT NULL DEFAULT '',
      aspect_ratio TEXT NOT NULL DEFAULT 'keep',
      ai_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS analysis_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label_code TEXT NOT NULL,
      question_text TEXT NOT NULL,
      prompt_hint TEXT NOT NULL DEFAULT '',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hotspots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fetch_date TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_platform TEXT NOT NULL,
      industry_tag TEXT NOT NULL,
      promoted_product TEXT NOT NULL,
      title TEXT NOT NULL,
      summary_or_content TEXT NOT NULL,
      original_url TEXT NOT NULL DEFAULT '',
      cover_image_url TEXT NOT NULL DEFAULT '',
      engagement_metric TEXT NOT NULL DEFAULT '',
      selling_formula TEXT NOT NULL DEFAULT '',
      answers_json TEXT NOT NULL DEFAULT '[]',
      recommended_copy_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_module TEXT NOT NULL,
      source_ref_id INTEGER,
      product_id INTEGER,
      selected_title TEXT NOT NULL,
      alternative_titles_json TEXT NOT NULL DEFAULT '[]',
      body TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      cover_suggestion TEXT NOT NULL DEFAULT '',
      reference_images_json TEXT NOT NULL DEFAULT '[]',
      reference_analysis TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS finished_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_module TEXT NOT NULL DEFAULT 'manual',
      source_draft_id INTEGER,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      images_json TEXT NOT NULL DEFAULT '[]',
      publish_status TEXT NOT NULL DEFAULT 'ready',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      linked_product_id INTEGER,
      linked_hotspot_id INTEGER,
      current_post_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      images_json TEXT NOT NULL DEFAULT '[]',
      extracted_post_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  function seedIfNeeded() {
    const upsertSetting = sqlite.prepare(
      `INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`
    );
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      if (k === "agentDefinition") {
        upsertSetting.run(k, JSON.stringify(v));
      } else {
        upsertSetting.run(k, String(v));
      }
    }

    // Remove untouched legacy seeded sample photo so user starts with a clean upload gallery
    sqlite
      .prepare(
        `
        DELETE FROM post_photos
        WHERE original_url = '/images/sample-xhs-card.jpg'
          AND current_url = '/images/sample-xhs-card.jpg'
          AND id NOT IN (SELECT DISTINCT photo_id FROM photo_edits)
      `
      )
      .run();
    sqlite
      .prepare(
        `
        UPDATE drafts
        SET reference_images_json = '[]'
        WHERE reference_images_json = '["/images/sample-xhs-card.jpg"]'
      `
      )
      .run();
    sqlite
      .prepare(
        `
        UPDATE hotspots
        SET cover_image_url = ''
        WHERE cover_image_url = '/images/sample-xhs-card.jpg'
      `
      )
      .run();

    const questionCount = (
      sqlite.prepare(`SELECT COUNT(*) as cnt FROM analysis_questions`).get() as {
        cnt: number;
      }
    ).cnt;
    if (questionCount === 0) {
      const insertQ = sqlite.prepare(`
        INSERT INTO analysis_questions (label_code, question_text, prompt_hint, is_enabled, sort_order)
        VALUES (?, ?, ?, 1, ?)
      `);
      DEFAULT_QUESTIONS.forEach((q, idx) => {
        insertQ.run(q.labelCode, q.questionText, q.promptHint, idx);
      });
    }

    const hotspotCount = (
      sqlite.prepare(`SELECT COUNT(*) as cnt FROM hotspots`).get() as {
        cnt: number;
      }
    ).cnt;
    if (hotspotCount === 0) {
      const qRows = sqlite
        .prepare(
          `SELECT id, label_code, question_text FROM analysis_questions ORDER BY sort_order ASC`
        )
        .all() as Array<{ id: number; label_code: string; question_text: string }>;

      const seedDateObj = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const seedDate = seedDateObj.toISOString().slice(0, 10);
      const insertHotspot = sqlite.prepare(`
        INSERT INTO hotspots (
          fetch_date, source_type, source_platform, industry_tag, promoted_product,
          title, summary_or_content, original_url, cover_image_url, engagement_metric,
          selling_formula, answers_json, recommended_copy_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insertHotspot.run(
        seedDate,
        "video",
        "B站家居生活好物",
        "香薰家居礼盒",
        "晶石扩香木质礼盒（客单价268元）",
        "花两百多买一块“会呼吸的石头”？放在书桌第3天，同事追着问链接",
        "视频前3秒不讲香调参数，而是关掉顶灯、打开百叶窗，拍阳光穿过琥珀晶石在木桌上投下光斑的瞬间；中段切入“下班回家推开门那一下的松弛感”与“送礼不撞款的体面”，评论区高赞都在问送男生/女生选哪款。",
        "https://www.bilibili.com/v/life/home",
        "",
        "播放 42.6万 · 点赞 3.1万 · 收藏 1.9万",
        "反常识价格悬念开场 + 光影感官特写替代参数说教 + 锚定“小众不撞款礼赠”临门转化",
        JSON.stringify([
          {
            questionId: qRows[0]?.id ?? 1,
            labelCode: qRows[0]?.label_code ?? "a",
            questionText: qRows[0]?.question_text ?? "用户为什么想点进来？",
            answer:
              "用“花两百多买一块石头？”制造价格与品类认知反差，配合极具氛围感的桌面侧逆光封面，精准勾起审美型消费人群的好奇心，完全没有传统带货视频的推销防备感。",
          },
          {
            questionId: qRows[1]?.id ?? 2,
            labelCode: qRows[1]?.label_code ?? "b",
            questionText: qRows[1]?.question_text ?? "用户为什么能看完？",
            answer:
              "叙事从“第一眼视觉惊艳”滑向“下班独处书桌的情绪开关”，每5秒切换一个微距质感镜头（木纹、晶石切面、开盒仪式感），把静态摆件拍出了动态生命力。",
          },
          {
            questionId: qRows[2]?.id ?? 3,
            labelCode: qRows[2]?.label_code ?? "c",
            questionText: qRows[2]?.question_text ?? "用户为什么想买我推销的东西？",
            answer:
              "把非刚需摆件重新定义为“每天陪伴自己的桌面情绪资产”与“送出去绝对不会被闲置的小众礼物”，并用礼盒手写卡细节打消了送礼不够隆重的顾虑。",
          },
        ]),
        JSON.stringify({
          titles: [
            "花两百多把“一片雨林的蓝”装进木框？放书桌第3天被问爆🦋",
            "送礼不想再撞款香薰鲜花？这件会随光变色的自然艺术品太绝了",
            "书房软装最后一块拼图：阳光照进来时，蓝闪蝶真的在发光",
          ],
          body: "以前总觉得标本是博物馆里冷冰冰的展品，直到把这只大蓝闪蝶摆上胡桃木书桌。\n\n早上九点阳光斜照进来的时候，它的翅膀不是印出来的颜料蓝，而是天然物理结构色——你稍微侧一点头，整片钴蓝色就像海面一样流动起来✨\n\n比起七天就会枯萎的鲜花，装在北美黑胡桃木深框里的它，更像一封可以保存很多年的自然情书。框底配了拉丁学名黄铜铭牌，不管是摆在自己书房发呆看，还是当生日礼物送给挑剔的朋友，拆盒那一刻的惊艳感真的拉满。\n\n🦋 温馨说明：标本源自正规人工繁育农场，非国家保护野生动物，安心收藏自然之美。",
          tags: [
            "蝴蝶标本",
            "大蓝闪蝶",
            "书房软装",
            "小众高级感礼物",
            "桌面改造",
            "自然美学",
          ],
          migrationNote:
            "直接复用原视频「价格认知反差标题 + 侧逆光动态光泽特写 + 对比鲜花易逝突出长久陪伴礼赠价值」三段式卖货模型。",
          coverSuggestion:
            "关掉房间主灯，仅留窗边侧逆光，手指轻托胡桃木框一角，捕捉蓝闪蝶翅膀半明半暗的金属折射。",
        })
      );

      insertHotspot.run(
        seedDate,
        "article",
        "消费品牌案例拆解",
        "博物馆文创礼品",
        "黄铜镂空立体标本风书签礼盒（客单价158元）",
        "把15元的普通书签卖到158元还断货：拆解博物馆文创如何靠“知识浪漫感”溢价十倍",
        "文章深度复盘某博物文创单品破圈路径：不卖功能性金属片，而是卖“夹在书页里的自然标本故事”——每份产品配一张独立物种档案卡与拉丁文编号，让买家觉得买到的不是工艺品，而是一份有文化谈资的收藏。",
        "https://36kr.com/",
        "/images/morpho-emblem.jpg",
        "行业热榜精读 · 收藏转化率超均值 2.8 倍",
        "弱化工具属性 + 强化“博物学档案卡/编号仪式感”制造文化溢价 + 给买家提供社交分享谈资",
        JSON.stringify([
          {
            questionId: qRows[0]?.id ?? 1,
            labelCode: qRows[0]?.label_code ?? "a",
            questionText: qRows[0]?.question_text ?? "用户为什么想点进来？",
            answer:
              "“小物件高溢价仍断货”自带极强反差感，封面突出精致黄铜铭牌与物种图鉴卡的博物学秩序美，吸引喜欢质感生活与文化审美的人群点击。",
          },
          {
            questionId: qRows[1]?.id ?? 2,
            labelCode: qRows[1]?.label_code ?? "b",
            questionText: qRows[1]?.question_text ?? "用户为什么能看完？",
            answer:
              "层层揭秘背后的科学浪漫故事（物种产地、结构色原理、手工装裱工序），满足了小红书用户既想看美图又想获得“审美谈资”的心理。",
          },
          {
            questionId: qRows[2]?.id ?? 3,
            labelCode: qRows[2]?.label_code ?? "c",
            questionText: qRows[2]?.question_text ?? "用户为什么想买我推销的东西？",
            answer:
              "通过“独立拉丁学名铭牌 + 物种科普档案卡”把商品从普通装饰画抬升为“私人迷你自然博物展”，买来自留显品味，送人有故事可讲。",
          },
        ]),
        JSON.stringify({
          titles: [
            "在家造一座1㎡私人自然博物角🦋 每次看它心情都静下来了",
            "比普通装饰画高级太多！自带黄铜学名铭牌的蝴蝶标本框",
            "懂浪漫的人都在送什么？把亿万年进化的结构色装裱成礼",
          ],
          body: "比起千篇一律的印刷装饰画，我越来越迷恋这种带着真实自然肌理的小众器物。\n\n框里这只蝴蝶翅膀上没有一滴蓝色色素，全靠鳞片纳米级的精密结构折射光线——想到这是大自然演化千万年才写出来的光学浪漫，每次抬头看一眼都觉得很治愈🌿\n\n深胡桃木外框搭配无酸米白底卡，下方镶了一枚刻着拉丁学名「Morpho peleides」的做旧黄铜铭牌，随盒还附一张物种产地与光学科普小卡。挂在玄关或者摆在阅读角，朋友来家里做客总要凑近看半天。\n\n（注：店内所有标本均为正规人工繁育非保护物种，合法合规收藏）",
          tags: [
            "蝴蝶标本",
            "博物学美学",
            "家居挂画推荐",
            "玄关装饰",
            "有故事的礼物",
            "手工装裱",
          ],
          migrationNote:
            "借用博物馆文创的「知识浪漫化 + 铭牌档案卡溢价」逻辑，讲透闪蝶“无色素物理结构色”的冷知识，拉高客单价接受度。",
          coverSuggestion:
            "微距特写框内黄铜拉丁学名铭牌与蝶翼边缘鳞片纹理，旁边虚化一本翻开的英文植物/博物图鉴。",
        })
      );
    }

    const draftCount = (
      sqlite.prepare(`SELECT COUNT(*) as cnt FROM drafts`).get() as {
        cnt: number;
      }
    ).cnt;
    if (draftCount === 0) {
      sqlite
        .prepare(
          `
          INSERT INTO drafts (
            source_module, selected_title, alternative_titles_json,
            body, tags_json, cover_suggestion, reference_images_json, reference_analysis, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
        )
        .run(
          "manual",
          "把一整片雨林的晨光，装进书桌一角🦋",
          JSON.stringify([
            "送礼不想撞款鲜花香薰？这幅胡桃木蝴蝶标本框被夸了一整年",
            "书房软装点睛之笔：会随光线变色的蓝闪蝶立体框",
          ]),
          "周末整理书桌，把新装裱好的大蓝闪蝶胡桃木框摆在了窗边。\n\n百叶窗的光落下来那一刻，原本深邃的翅面突然泛起一层金属钴蓝色的微光，像把一小片静止的热带海洋留在了房间里✨\n\n实木深框做了防尘防紫外线处理，配了拉丁学名黄铜铭牌，不管是留给自己当阅读角的陪伴，还是作为纪念日礼物送给重要的人，都是一份不会凋谢的心意。\n\n🦋 标本源自正规人工繁育农场，非国家保护野生动物，安心欣赏自然造物之美。",
          JSON.stringify(["蝴蝶标本", "大蓝闪蝶", "书房软装", "小众生日礼物", "家居美学"]),
          "清晨自然侧光45°斜拍胡桃木框与尤加利叶同框画面",
          JSON.stringify([]),
          "示范草稿：融合家居光影氛围开场 + 结构色稀缺感描写 + 礼赠长久陪伴价值收尾。",
          "ready"
        );
    }
  }

  seedIfNeeded();

  function renumberQuestionLabels() {
    const rows = sqlite
      .prepare(`SELECT id FROM analysis_questions ORDER BY sort_order ASC, id ASC`)
      .all() as Array<{ id: number }>;
    const updateStmt = sqlite.prepare(
      `UPDATE analysis_questions SET label_code = ?, sort_order = ?, updated_at = datetime('now') WHERE id = ?`
    );
    const tx = sqlite.transaction(() => {
      rows.forEach((row, idx) => {
        updateStmt.run(indexToLabelCode(idx), idx, row.id);
      });
    });
    tx();
  }

  function getSettings(): AppSettings {
    const rows = sqlite.prepare(`SELECT key, value FROM settings`).all() as Array<{
      key: string;
      value: string;
    }>;
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const rawPersona = map.get("accountPersona") || DEFAULT_SETTINGS.accountPersona;
    const parsedAgent = parseJsonSafe<Partial<AgentDefinition> | null>(
      map.get("agentDefinition"),
      null
    );
    const agentDefinition = normalizeAgentDefinition(parsedAgent, rawPersona);

    return {
      aiProvider:
        (map.get("aiProvider") as AppSettings["aiProvider"]) ||
        DEFAULT_SETTINGS.aiProvider,
      geminiApiKey: map.get("geminiApiKey") ?? DEFAULT_SETTINGS.geminiApiKey,
      geminiVisionModel:
        map.get("geminiVisionModel") || DEFAULT_SETTINGS.geminiVisionModel,
      geminiTextModel:
        map.get("geminiTextModel") || DEFAULT_SETTINGS.geminiTextModel,
      geminiImageModel:
        map.get("geminiImageModel") || DEFAULT_SETTINGS.geminiImageModel,
      geminiBaseUrl: map.get("geminiBaseUrl") ?? DEFAULT_SETTINGS.geminiBaseUrl,
      openaiBaseUrl:
        map.get("openaiBaseUrl") || DEFAULT_SETTINGS.openaiBaseUrl,
      openaiApiKey: map.get("openaiApiKey") ?? DEFAULT_SETTINGS.openaiApiKey,
      openaiVisionModel:
        map.get("openaiVisionModel") || DEFAULT_SETTINGS.openaiVisionModel,
      openaiTextModel:
        map.get("openaiTextModel") || DEFAULT_SETTINGS.openaiTextModel,
      openaiImageModel:
        map.get("openaiImageModel") || DEFAULT_SETTINGS.openaiImageModel,
      dailyHotspotLimit: Math.max(
        1,
        Math.min(
          20,
          Number.parseInt(
            map.get("dailyHotspotLimit") ||
              String(DEFAULT_SETTINGS.dailyHotspotLimit),
            10
          ) || DEFAULT_SETTINGS.dailyHotspotLimit
        )
      ),
      dailyScheduleTime:
        map.get("dailyScheduleTime") || DEFAULT_SETTINGS.dailyScheduleTime,
      accountPersona: agentDefinition.audienceAndTone,
      agentDefinition,
    };
  }

  function getPublicSettings(env: NodeJS.ProcessEnv = process.env): PublicAppSettings {
    const s = getSettings();
    const hasGeminiKey = Boolean(s.geminiApiKey.trim());
    const hasEnvGeminiKey = Boolean(env.GEMINI_API_KEY?.trim());
    const hasOpenaiKey = Boolean(s.openaiApiKey.trim());
    const hasEnvOpenaiKey = Boolean(env.OPENAI_API_KEY?.trim());

    const hasActiveApiKey =
      s.aiProvider === "gemini"
        ? hasGeminiKey || hasEnvGeminiKey
        : hasOpenaiKey || hasEnvOpenaiKey;

    const activeModelDisplay =
      s.aiProvider === "gemini"
        ? `Gemini · ${s.geminiTextModel}`
        : `自定义 API · ${s.openaiTextModel}`;

    const activeImageModelDisplay =
      s.aiProvider === "gemini"
        ? `Gemini · ${s.geminiImageModel}`
        : `自定义 API · ${s.openaiImageModel}`;

    return {
      aiProvider: s.aiProvider,
      geminiApiKeyMasked: maskSecret(s.geminiApiKey),
      hasGeminiKey,
      hasEnvGeminiKey,
      geminiVisionModel: s.geminiVisionModel,
      geminiTextModel: s.geminiTextModel,
      geminiImageModel: s.geminiImageModel,
      geminiBaseUrl: s.geminiBaseUrl,
      openaiBaseUrl: s.openaiBaseUrl,
      openaiApiKeyMasked: maskSecret(s.openaiApiKey),
      hasOpenaiKey,
      hasEnvOpenaiKey,
      openaiVisionModel: s.openaiVisionModel,
      openaiTextModel: s.openaiTextModel,
      openaiImageModel: s.openaiImageModel,
      hasActiveApiKey,
      activeModelDisplay,
      activeImageModelDisplay,
      dailyHotspotLimit: s.dailyHotspotLimit,
      dailyScheduleTime: s.dailyScheduleTime,
      accountPersona: s.accountPersona,
      agentDefinition: s.agentDefinition,
    };
  }

  function updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = getSettings();
    const upsert = sqlite.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );
    const tx = sqlite.transaction(() => {
      for (const [key, rawVal] of Object.entries(patch)) {
        if (rawVal === undefined) continue;
        if (
          (key === "geminiApiKey" || key === "openaiApiKey") &&
          typeof rawVal === "string" &&
          rawVal.includes("••••")
        ) {
          // Preserve existing secret when masked placeholder is sent back from UI
          continue;
        }
        if (key === "agentDefinition" && rawVal && typeof rawVal === "object") {
          const merged = normalizeAgentDefinition({
            ...current.agentDefinition,
            ...(rawVal as Partial<AgentDefinition>),
          });
          upsert.run("agentDefinition", JSON.stringify(merged));
          upsert.run("accountPersona", merged.audienceAndTone);
        } else if (key === "dailyHotspotLimit") {
          const clamped = Math.max(1, Math.min(20, Number(rawVal) || 5));
          upsert.run(key, String(clamped));
        } else if (key === "accountPersona") {
          const personaText = String(rawVal);
          upsert.run("accountPersona", personaText);
          if (!patch.agentDefinition) {
            const merged = normalizeAgentDefinition({
              ...current.agentDefinition,
              audienceAndTone: personaText,
            });
            upsert.run("agentDefinition", JSON.stringify(merged));
          }
        } else {
          upsert.run(key, String(rawVal));
        }
      }
    });
    tx();
    return getSettings();
  }

  function resetAgentDefinition(): AppSettings {
    return updateSettings({ agentDefinition: DEFAULT_AGENT_DEFINITION });
  }

  // ---- Post Photos & AI Image Edits ----

  function mapPhotoEditRow(row: Record<string, unknown>): PhotoEditRecord {
    return {
      id: Number(row.id),
      photoId: Number(row.photo_id),
      instruction: String(row.instruction),
      sourceUrl: String(row.source_url),
      resultUrl: String(row.result_url),
      modelUsed: String(row.model_used),
      aspectRatio: (String(row.aspect_ratio) || "keep") as PhotoAspectRatio,
      aiNote: String(row.ai_note),
      createdAt: String(row.created_at),
    };
  }

  function mapPhotoRow(
    row: Record<string, unknown>,
    edits: PhotoEditRecord[]
  ): PostPhoto {
    return {
      id: Number(row.id),
      title: String(row.title),
      originalUrl: String(row.original_url),
      currentUrl: String(row.current_url),
      mimeType: String(row.mime_type),
      notes: String(row.notes),
      edits,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  function listPhotos(): PostPhoto[] {
    const rows = sqlite
      .prepare(`SELECT * FROM post_photos ORDER BY updated_at DESC, id DESC`)
      .all() as Array<Record<string, unknown>>;
    const editRows = sqlite
      .prepare(`SELECT * FROM photo_edits ORDER BY id ASC`)
      .all() as Array<Record<string, unknown>>;

    const editsByPhoto = new Map<number, PhotoEditRecord[]>();
    for (const r of editRows) {
      const edit = mapPhotoEditRow(r);
      const list = editsByPhoto.get(edit.photoId) || [];
      list.push(edit);
      editsByPhoto.set(edit.photoId, list);
    }

    return rows.map((r) => mapPhotoRow(r, editsByPhoto.get(Number(r.id)) || []));
  }

  function getPhoto(id: number): PostPhoto | null {
    const row = sqlite
      .prepare(`SELECT * FROM post_photos WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    const editRows = sqlite
      .prepare(`SELECT * FROM photo_edits WHERE photo_id = ? ORDER BY id ASC`)
      .all(id) as Array<Record<string, unknown>>;
    return mapPhotoRow(row, editRows.map(mapPhotoEditRow));
  }

  function createPhoto(input: CreatePhotoInput): PostPhoto {
    const info = sqlite
      .prepare(
        `
        INSERT INTO post_photos (title, original_url, current_url, mime_type, notes)
        VALUES (?, ?, ?, ?, ?)
      `
      )
      .run(
        (input.title || "我的实拍配图").trim(),
        input.originalUrl,
        input.originalUrl,
        input.mimeType || "image/jpeg",
        (input.notes || "").trim()
      );
    return getPhoto(Number(info.lastInsertRowid))!;
  }

  function updatePhoto(
    id: number,
    patch: { title?: string; currentUrl?: string; notes?: string }
  ): PostPhoto {
    const existing = getPhoto(id);
    if (!existing) {
      throw new Error(`配图 #${id} 不存在`);
    }
    sqlite
      .prepare(
        `
        UPDATE post_photos
        SET title = ?, current_url = ?, notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `
      )
      .run(
        (patch.title ?? existing.title).trim(),
        patch.currentUrl ?? existing.currentUrl,
        (patch.notes ?? existing.notes).trim(),
        id
      );
    return getPhoto(id)!;
  }

  function addPhotoEdit(input: AddPhotoEditInput): PostPhoto {
    const existing = getPhoto(input.photoId);
    if (!existing) {
      throw new Error(`配图 #${input.photoId} 不存在`);
    }
    const tx = sqlite.transaction(() => {
      sqlite
        .prepare(
          `
          INSERT INTO photo_edits (photo_id, instruction, source_url, result_url, model_used, aspect_ratio, ai_note)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `
        )
        .run(
          input.photoId,
          input.instruction.trim(),
          input.sourceUrl,
          input.resultUrl,
          input.modelUsed,
          input.aspectRatio,
          (input.aiNote || "").trim()
        );
      sqlite
        .prepare(
          `UPDATE post_photos SET current_url = ?, updated_at = datetime('now') WHERE id = ?`
        )
        .run(input.resultUrl, input.photoId);
    });
    tx();
    return getPhoto(input.photoId)!;
  }

  function deletePhotoEdit(photoId: number, editId: number): PostPhoto {
    const existing = getPhoto(photoId);
    if (!existing) {
      throw new Error(`配图 #${photoId} 不存在`);
    }
    const targetEdit = existing.edits.find((e) => e.id === editId);
    const tx = sqlite.transaction(() => {
      sqlite
        .prepare(`DELETE FROM photo_edits WHERE id = ? AND photo_id = ?`)
        .run(editId, photoId);
      if (targetEdit && existing.currentUrl === targetEdit.resultUrl) {
        const remaining = existing.edits.filter((e) => e.id !== editId);
        const fallbackUrl =
          remaining[remaining.length - 1]?.resultUrl || existing.originalUrl;
        sqlite
          .prepare(
            `UPDATE post_photos SET current_url = ?, updated_at = datetime('now') WHERE id = ?`
          )
          .run(fallbackUrl, photoId);
      }
    });
    tx();
    return getPhoto(photoId)!;
  }

  function deletePhoto(id: number): void {
    sqlite.prepare(`DELETE FROM post_photos WHERE id = ?`).run(id);
  }

  // ---- Analysis Questions ----

  function mapQuestionRow(row: Record<string, unknown>): AnalysisQuestion {
    return {
      id: Number(row.id),
      labelCode: String(row.label_code),
      questionText: String(row.question_text),
      promptHint: String(row.prompt_hint),
      isEnabled: Number(row.is_enabled) === 1,
      sortOrder: Number(row.sort_order),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  function listQuestions(searchQuery?: string): AnalysisQuestion[] {
    if (searchQuery && searchQuery.trim()) {
      const pattern = `%${searchQuery.trim()}%`;
      const rows = sqlite
        .prepare(
          `SELECT * FROM analysis_questions
           WHERE question_text LIKE ? OR prompt_hint LIKE ? OR label_code LIKE ?
           ORDER BY sort_order ASC, id ASC`
        )
        .all(pattern, pattern, pattern) as Array<Record<string, unknown>>;
      return rows.map(mapQuestionRow);
    }
    const rows = sqlite
      .prepare(`SELECT * FROM analysis_questions ORDER BY sort_order ASC, id ASC`)
      .all() as Array<Record<string, unknown>>;
    return rows.map(mapQuestionRow);
  }

  function createQuestion(input: CreateQuestionInput): AnalysisQuestion {
    const count = (
      sqlite.prepare(`SELECT COUNT(*) as cnt FROM analysis_questions`).get() as {
        cnt: number;
      }
    ).cnt;
    const info = sqlite
      .prepare(
        `
        INSERT INTO analysis_questions (label_code, question_text, prompt_hint, is_enabled, sort_order)
        VALUES (?, ?, ?, ?, ?)
      `
      )
      .run(
        indexToLabelCode(count),
        input.questionText.trim(),
        (input.promptHint || "").trim(),
        input.isEnabled === false ? 0 : 1,
        count
      );
    renumberQuestionLabels();
    const row = sqlite
      .prepare(`SELECT * FROM analysis_questions WHERE id = ?`)
      .get(info.lastInsertRowid) as Record<string, unknown>;
    return mapQuestionRow(row);
  }

  function updateQuestion(
    id: number,
    patch: Partial<CreateQuestionInput>
  ): AnalysisQuestion {
    const existing = sqlite
      .prepare(`SELECT * FROM analysis_questions WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      throw new Error(`问题 #${id} 不存在`);
    }
    const current = mapQuestionRow(existing);
    sqlite
      .prepare(
        `
        UPDATE analysis_questions
        SET question_text = ?, prompt_hint = ?, is_enabled = ?, updated_at = datetime('now')
        WHERE id = ?
      `
      )
      .run(
        (patch.questionText ?? current.questionText).trim(),
        (patch.promptHint ?? current.promptHint).trim(),
        (patch.isEnabled ?? current.isEnabled) ? 1 : 0,
        id
      );
    const updated = sqlite
      .prepare(`SELECT * FROM analysis_questions WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapQuestionRow(updated);
  }

  function deleteQuestion(id: number): void {
    sqlite.prepare(`DELETE FROM analysis_questions WHERE id = ?`).run(id);
    renumberQuestionLabels();
  }

  function reorderQuestions(orderedIds: number[]): AnalysisQuestion[] {
    const updateOrder = sqlite.prepare(
      `UPDATE analysis_questions SET sort_order = ?, label_code = ?, updated_at = datetime('now') WHERE id = ?`
    );
    const tx = sqlite.transaction(() => {
      orderedIds.forEach((id, idx) => {
        updateOrder.run(idx, indexToLabelCode(idx), id);
      });
    });
    tx();
    renumberQuestionLabels();
    return listQuestions();
  }

  function resetDefaultQuestions(): AnalysisQuestion[] {
    const insertQ = sqlite.prepare(`
      INSERT INTO analysis_questions (label_code, question_text, prompt_hint, is_enabled, sort_order)
      VALUES (?, ?, ?, 1, ?)
    `);
    const tx = sqlite.transaction(() => {
      sqlite.prepare(`DELETE FROM analysis_questions`).run();
      DEFAULT_QUESTIONS.forEach((q, idx) => {
        insertQ.run(q.labelCode, q.questionText, q.promptHint, idx);
      });
    });
    tx();
    return listQuestions();
  }

  // ---- Hotspots ----

  function mapHotspotRow(row: Record<string, unknown>): HotspotItem {
    return {
      id: Number(row.id),
      fetchDate: String(row.fetch_date),
      sourceType: String(row.source_type) as HotspotSourceType,
      sourcePlatform: String(row.source_platform),
      industryTag: String(row.industry_tag),
      promotedProduct: String(row.promoted_product),
      title: String(row.title),
      summaryOrContent: String(row.summary_or_content),
      originalUrl: String(row.original_url),
      coverImageUrl: String(row.cover_image_url),
      engagementMetric: String(row.engagement_metric),
      sellingFormula: String(row.selling_formula),
      answers: parseJsonSafe<HotspotAnswer[]>(String(row.answers_json), []),
      recommendedCopy: parseJsonSafe<RecommendedCopy>(
        String(row.recommended_copy_json),
        {
          titles: [],
          body: "",
          tags: [],
          migrationNote: "",
        }
      ),
      createdAt: String(row.created_at),
    };
  }

  function listHotspots(filter?: {
    date?: string;
    industry?: string;
    search?: string;
  }): HotspotItem[] {
    const clauses: string[] = [];
    const params: string[] = [];
    if (filter?.date) {
      clauses.push(`fetch_date = ?`);
      params.push(filter.date);
    }
    if (filter?.industry) {
      clauses.push(`industry_tag = ?`);
      params.push(filter.industry);
    }
    if (filter?.search?.trim()) {
      const p = `%${filter.search.trim()}%`;
      clauses.push(
        `(title LIKE ? OR promoted_product LIKE ? OR industry_tag LIKE ? OR selling_formula LIKE ?)`
      );
      params.push(p, p, p, p);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = sqlite
      .prepare(
        `SELECT * FROM hotspots ${whereSql} ORDER BY fetch_date DESC, id DESC`
      )
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map(mapHotspotRow);
  }

  function getHotspot(id: number): HotspotItem | null {
    const row = sqlite
      .prepare(`SELECT * FROM hotspots WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapHotspotRow(row) : null;
  }

  function createHotspot(input: CreateHotspotInput): HotspotItem {
    const info = sqlite
      .prepare(
        `
        INSERT INTO hotspots (
          fetch_date, source_type, source_platform, industry_tag, promoted_product,
          title, summary_or_content, original_url, cover_image_url, engagement_metric,
          selling_formula, answers_json, recommended_copy_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        input.fetchDate,
        input.sourceType,
        input.sourcePlatform,
        input.industryTag,
        input.promotedProduct,
        input.title,
        input.summaryOrContent,
        input.originalUrl || "",
        input.coverImageUrl || "",
        input.engagementMetric || "",
        input.sellingFormula,
        JSON.stringify(input.answers),
        JSON.stringify(input.recommendedCopy)
      );
    return getHotspot(Number(info.lastInsertRowid))!;
  }

  function updateHotspotAnalysis(
    id: number,
    patch: {
      industryTag?: string;
      promotedProduct?: string;
      sellingFormula: string;
      answers: HotspotAnswer[];
      recommendedCopy: RecommendedCopy;
    }
  ): HotspotItem {
    const current = getHotspot(id);
    if (!current) {
      throw new Error(`热点 #${id} 不存在`);
    }
    sqlite
      .prepare(
        `
        UPDATE hotspots
        SET industry_tag = ?, promoted_product = ?, selling_formula = ?,
            answers_json = ?, recommended_copy_json = ?
        WHERE id = ?
      `
      )
      .run(
        patch.industryTag ?? current.industryTag,
        patch.promotedProduct ?? current.promotedProduct,
        patch.sellingFormula,
        JSON.stringify(patch.answers),
        JSON.stringify(patch.recommendedCopy),
        id
      );
    return getHotspot(id)!;
  }

  function deleteHotspot(id: number): void {
    sqlite.prepare(`DELETE FROM hotspots WHERE id = ?`).run(id);
  }

  function countHotspotsForDate(date: string): number {
    const row = sqlite
      .prepare(
        `SELECT COUNT(*) as cnt FROM hotspots WHERE fetch_date = ? AND source_type != 'manual'`
      )
      .get(date) as { cnt: number };
    return row.cnt;
  }

  // ---- Drafts ----

  function mapDraftRow(row: Record<string, unknown>): DraftPost {
    return {
      id: Number(row.id),
      sourceModule: String(row.source_module) as DraftSourceModule,
      sourceRefId: row.source_ref_id === null ? null : Number(row.source_ref_id),
      selectedTitle: String(row.selected_title),
      alternativeTitles: parseJsonSafe<string[]>(
        String(row.alternative_titles_json),
        []
      ),
      body: String(row.body),
      tags: parseJsonSafe<string[]>(String(row.tags_json), []),
      coverSuggestion: String(row.cover_suggestion),
      referenceImages: parseJsonSafe<string[]>(
        String(row.reference_images_json),
        []
      ),
      referenceAnalysis: String(row.reference_analysis),
      status: String(row.status) as DraftStatus,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  function listDrafts(filter?: {
    status?: DraftStatus;
    sourceModule?: DraftSourceModule;
    search?: string;
  }): DraftPost[] {
    const clauses: string[] = [];
    const params: string[] = [];
    if (filter?.status) {
      clauses.push(`status = ?`);
      params.push(filter.status);
    }
    if (filter?.sourceModule) {
      clauses.push(`source_module = ?`);
      params.push(filter.sourceModule);
    }
    if (filter?.search?.trim()) {
      const p = `%${filter.search.trim()}%`;
      clauses.push(`(selected_title LIKE ? OR body LIKE ?)`);
      params.push(p, p);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = sqlite
      .prepare(`SELECT * FROM drafts ${whereSql} ORDER BY updated_at DESC, id DESC`)
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map(mapDraftRow);
  }

  function getDraft(id: number): DraftPost | null {
    const row = sqlite
      .prepare(`SELECT * FROM drafts WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapDraftRow(row) : null;
  }

  function createDraft(input: CreateDraftInput): DraftPost {
    const info = sqlite
      .prepare(
        `
        INSERT INTO drafts (
          source_module, source_ref_id, selected_title, alternative_titles_json,
          body, tags_json, cover_suggestion, reference_images_json, reference_analysis, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        input.sourceModule,
        input.sourceRefId ?? null,
        input.selectedTitle,
        JSON.stringify(input.alternativeTitles ?? []),
        input.body,
        JSON.stringify(input.tags ?? []),
        input.coverSuggestion ?? "",
        JSON.stringify(input.referenceImages ?? []),
        input.referenceAnalysis ?? "",
        input.status ?? "draft"
      );
    return getDraft(Number(info.lastInsertRowid))!;
  }

  function updateDraft(
    id: number,
    patch: Partial<CreateDraftInput>
  ): DraftPost {
    const current = getDraft(id);
    if (!current) {
      throw new Error(`草稿 #${id} 不存在`);
    }
    sqlite
      .prepare(
        `
        UPDATE drafts
        SET selected_title = ?, alternative_titles_json = ?,
            body = ?, tags_json = ?, cover_suggestion = ?, reference_images_json = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `
      )
      .run(
        patch.selectedTitle ?? current.selectedTitle,
        JSON.stringify(patch.alternativeTitles ?? current.alternativeTitles),
        patch.body ?? current.body,
        JSON.stringify(patch.tags ?? current.tags),
        patch.coverSuggestion ?? current.coverSuggestion,
        JSON.stringify(patch.referenceImages ?? current.referenceImages),
        patch.status ?? current.status,
        id
      );
    return getDraft(id)!;
  }

  function deleteDraft(id: number): void {
    sqlite.prepare(`DELETE FROM drafts WHERE id = ?`).run(id);
  }

  // ---- Finished Posts (Assembled Xiaohongshu Notes) ----

  function mapFinishedPostRow(row: Record<string, unknown>): FinishedPost {
    return {
      id: Number(row.id),
      sourceModule: String(row.source_module) as FinishedPostSource,
      sourceDraftId:
        row.source_draft_id === null ? null : Number(row.source_draft_id),
      title: String(row.title),
      body: String(row.body),
      tags: parseJsonSafe<string[]>(String(row.tags_json), []),
      images: parseJsonSafe<FinishedPostImage[]>(String(row.images_json), []),
      publishStatus: String(row.publish_status) as FinishedPostStatus,
      notes: String(row.notes || ""),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  function listFinishedPosts(filter?: {
    publishStatus?: FinishedPostStatus;
    search?: string;
  }): FinishedPost[] {
    const clauses: string[] = [];
    const params: string[] = [];
    if (filter?.publishStatus) {
      clauses.push(`publish_status = ?`);
      params.push(filter.publishStatus);
    }
    if (filter?.search?.trim()) {
      const p = `%${filter.search.trim()}%`;
      clauses.push(`(title LIKE ? OR body LIKE ? OR tags_json LIKE ?)`);
      params.push(p, p, p);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = sqlite
      .prepare(
        `SELECT * FROM finished_posts ${whereSql} ORDER BY updated_at DESC, id DESC`
      )
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map(mapFinishedPostRow);
  }

  function getFinishedPost(id: number): FinishedPost | null {
    const row = sqlite
      .prepare(`SELECT * FROM finished_posts WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapFinishedPostRow(row) : null;
  }

  function createFinishedPost(input: CreateFinishedPostInput): FinishedPost {
    const info = sqlite
      .prepare(
        `
        INSERT INTO finished_posts (
          source_module, source_draft_id, title, body, tags_json,
          images_json, publish_status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        input.sourceModule || "manual",
        input.sourceDraftId ?? null,
        input.title,
        input.body,
        JSON.stringify(input.tags ?? []),
        JSON.stringify(input.images ?? []),
        input.publishStatus ?? "ready",
        input.notes ?? ""
      );
    return getFinishedPost(Number(info.lastInsertRowid))!;
  }

  function updateFinishedPost(
    id: number,
    patch: Partial<CreateFinishedPostInput>
  ): FinishedPost {
    const current = getFinishedPost(id);
    if (!current) {
      throw new Error(`成品文案 #${id} 不存在`);
    }
    sqlite
      .prepare(
        `
        UPDATE finished_posts
        SET title = ?, body = ?, tags_json = ?, images_json = ?,
            publish_status = ?, notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `
      )
      .run(
        patch.title !== undefined ? patch.title : current.title,
        patch.body !== undefined ? patch.body : current.body,
        JSON.stringify(patch.tags ?? current.tags),
        JSON.stringify(patch.images ?? current.images),
        patch.publishStatus ?? current.publishStatus,
        patch.notes !== undefined ? patch.notes : current.notes,
        id
      );
    return getFinishedPost(id)!;
  }

  function deleteFinishedPost(id: number): void {
    sqlite.prepare(`DELETE FROM finished_posts WHERE id = ?`).run(id);
  }

  // ---- Chat Sessions ----

  function mapSessionRow(row: Record<string, unknown>): ChatSession {
    return {
      id: Number(row.id),
      title: String(row.title),
      linkedHotspotId:
        row.linked_hotspot_id === null ? null : Number(row.linked_hotspot_id),
      currentPost: parseJsonSafe<StructuredPostDraft | null>(
        row.current_post_json ? String(row.current_post_json) : null,
        null
      ),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  function mapMessageRow(row: Record<string, unknown>): ChatMessage {
    return {
      id: Number(row.id),
      sessionId: Number(row.session_id),
      role: String(row.role) as ChatMessage["role"],
      content: String(row.content),
      images: parseJsonSafe<string[]>(String(row.images_json), []),
      extractedPost: parseJsonSafe<StructuredPostDraft | null>(
        row.extracted_post_json ? String(row.extracted_post_json) : null,
        null
      ),
      createdAt: String(row.created_at),
    };
  }

  function listChatSessions(): ChatSession[] {
    const rows = sqlite
      .prepare(`SELECT * FROM chat_sessions ORDER BY updated_at DESC, id DESC`)
      .all() as Array<Record<string, unknown>>;
    return rows.map(mapSessionRow);
  }

  function getChatSession(id: number): ChatSession | null {
    const row = sqlite
      .prepare(`SELECT * FROM chat_sessions WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    const session = mapSessionRow(row);
    const msgRows = sqlite
      .prepare(
        `SELECT * FROM chat_messages WHERE session_id = ? ORDER BY id ASC`
      )
      .all(id) as Array<Record<string, unknown>>;
    session.messages = msgRows.map(mapMessageRow);
    return session;
  }

  function createChatSession(input: {
    title?: string;
    linkedHotspotId?: number | null;
    currentPost?: StructuredPostDraft | null;
  }): ChatSession {
    const info = sqlite
      .prepare(
        `
        INSERT INTO chat_sessions (title, linked_hotspot_id, current_post_json)
        VALUES (?, ?, ?)
      `
      )
      .run(
        (input.title || "新的灵感构思").trim(),
        input.linkedHotspotId ?? null,
        input.currentPost ? JSON.stringify(input.currentPost) : null
      );
    return getChatSession(Number(info.lastInsertRowid))!;
  }

  function appendChatMessage(input: {
    sessionId: number;
    role: "user" | "assistant";
    content: string;
    images?: string[];
    extractedPost?: StructuredPostDraft | null;
  }): ChatMessage {
    const info = sqlite
      .prepare(
        `
        INSERT INTO chat_messages (session_id, role, content, images_json, extracted_post_json)
        VALUES (?, ?, ?, ?, ?)
      `
      )
      .run(
        input.sessionId,
        input.role,
        input.content,
        JSON.stringify(input.images ?? []),
        input.extractedPost ? JSON.stringify(input.extractedPost) : null
      );
    sqlite
      .prepare(`UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ?`)
      .run(input.sessionId);
    const row = sqlite
      .prepare(`SELECT * FROM chat_messages WHERE id = ?`)
      .get(info.lastInsertRowid) as Record<string, unknown>;
    return mapMessageRow(row);
  }

  function updateChatSessionMeta(
    id: number,
    patch: {
      title?: string;
      linkedHotspotId?: number | null;
      currentPost?: StructuredPostDraft | null;
    }
  ): ChatSession {
    const current = getChatSession(id);
    if (!current) {
      throw new Error(`对话 #${id} 不存在`);
    }
    const nextPost =
      patch.currentPost !== undefined ? patch.currentPost : current.currentPost;
    sqlite
      .prepare(
        `
        UPDATE chat_sessions
        SET title = ?, linked_hotspot_id = ?,
            current_post_json = ?, updated_at = datetime('now')
        WHERE id = ?
      `
      )
      .run(
        (patch.title ?? current.title).trim(),
        patch.linkedHotspotId !== undefined
          ? patch.linkedHotspotId
          : current.linkedHotspotId,
        nextPost ? JSON.stringify(nextPost) : null,
        id
      );
    return getChatSession(id)!;
  }

  function updateChatSessionPost(
    id: number,
    post: StructuredPostDraft | null
  ): ChatSession {
    return updateChatSessionMeta(id, { currentPost: post });
  }

  function deleteChatSession(id: number): void {
    sqlite.prepare(`DELETE FROM chat_sessions WHERE id = ?`).run(id);
  }

  function close(): void {
    sqlite.close();
  }

  return {
    getSettings,
    getPublicSettings,
    updateSettings,
    resetAgentDefinition,
    listPhotos,
    getPhoto,
    createPhoto,
    updatePhoto,
    addPhotoEdit,
    deletePhotoEdit,
    deletePhoto,
    listQuestions,
    createQuestion,
    updateQuestion,
    deleteQuestion,
    reorderQuestions,
    resetDefaultQuestions,
    listHotspots,
    getHotspot,
    createHotspot,
    updateHotspotAnalysis,
    deleteHotspot,
    countHotspotsForDate,
    listDrafts,
    getDraft,
    createDraft,
    updateDraft,
    deleteDraft,
    listFinishedPosts,
    getFinishedPost,
    createFinishedPost,
    updateFinishedPost,
    deleteFinishedPost,
    listChatSessions,
    getChatSession,
    createChatSession,
    appendChatMessage,
    updateChatSessionMeta,
    updateChatSessionPost,
    deleteChatSession,
    close,
  };
}

export type WorkbenchDb = ReturnType<typeof createWorkbenchDb>;

const globalForDb = globalThis as unknown as {
  __butterflyWorkbenchDb?: WorkbenchDb;
};

export function getDb(): WorkbenchDb {
  if (!globalForDb.__butterflyWorkbenchDb) {
    globalForDb.__butterflyWorkbenchDb = createWorkbenchDb();
  }
  return globalForDb.__butterflyWorkbenchDb;
}
