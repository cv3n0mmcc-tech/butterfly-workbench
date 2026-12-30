"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  ImagePlus,
  Sparkles,
  UploadCloud,
  Wand2,
  X,
} from "lucide-react";
import { type EditablePostValue, PostEditor } from "./PostEditor";
import { apiRequest } from "@/lib/ui-helpers";
import type {
  DraftPost,
  ImitatedTitleOption,
  PostPhoto,
  ScreenshotHookBreakdown,
} from "@/lib/types";

interface ScreenshotStudioProps {
  photos: PostPhoto[];
  hasActiveApiKey: boolean;
  activeCoverUrl?: string;
  onSelectCoverUrl: (url: string) => void;
  onOpenPhotoStudio: () => void;
  onDraftSaved: (draft: DraftPost) => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

const DIRECTION_CHIPS = [
  "主打书房/办公桌光影软装氛围",
  "主打闺蜜/恋人小众高级感生日礼物",
  "主打物理结构色博物学科普种草",
  "主打乔迁新居玄关装饰不撞款",
];

const INITIAL_HOOK: ScreenshotHookBreakdown = {
  extractedTitle: "示范参考：把一片热带雨林装进书桌，阳光照进来时它真的在发光",
  imageHook: "暖阳百叶窗侧逆光特写 + 胡桃木质感边框 + 钴蓝色蝶翼金属反光视觉焦点",
  titleHook: "用「把雨林装进书桌」+「阳光照进来在发光」制造强烈画面悬念与审美好奇缺口",
  synergyLogic:
    "封面先用克制干净的光影反差吸引审美人群停留，标题不直接喊卖货，而是点破「会随光发光」的反常识细节，图给视觉冲击、标题给好奇理由，促使读者忍不住点进帖子看清到底是什么物件。",
  reusableFormula: "高质感局部光影视觉焦点（图）+ 制造反常识/情绪好奇缺口（标题）",
};

const INITIAL_TITLE_OPTIONS: ImitatedTitleOption[] = [
  {
    title: "把一整片雨林的晨光，装进书桌一角🦋",
    angle: "光影氛围",
    hookMatch: "配合窗边侧逆光标本实拍图，突出书桌一角的静态美感与光影流动",
  },
  {
    title: "花两百多买一幅“会随光变色”的标本？被问爆了",
    angle: "悬念反差",
    hookMatch: "用价格+“随光变色”反常识钩子配合蝶翼折射特写，拉高点击好奇心",
  },
  {
    title: "送礼不想再撞款香薰鲜花？这只蓝闪蝶太绝了",
    angle: "礼赠痛点",
    hookMatch: "直击送礼撞款焦虑，配图展示礼盒拆封与拉丁学名黄铜铭牌细节",
  },
  {
    title: "没有一滴蓝色颜料？阳光落下来时它在发光✨",
    angle: "博物奇观",
    hookMatch: "用物理结构色冷知识做信息差，配图用微距突出鳞片金属钴蓝光泽",
  },
];

export function ScreenshotStudio({
  photos,
  hasActiveApiKey,
  activeCoverUrl,
  onSelectCoverUrl,
  onOpenPhotoStudio,
  onDraftSaved,
  onMissingApiKey,
  onNotify,
}: ScreenshotStudioProps) {
  const fileInputId = useId();
  const origTitleInputId = useId();
  const directionInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [imageUrls, setImageUrls] = useState<string[]>([
    "/images/sample-xhs-card.jpg",
  ]);
  const [originalTitle, setOriginalTitle] = useState("");
  const [directionNote, setDirectionNote] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [analyzingHook, setAnalyzingHook] = useState(false);
  const [expandingCopy, setExpandingCopy] = useState(false);
  const [runningFull, setRunningFull] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  const [hookBreakdown, setHookBreakdown] =
    useState<ScreenshotHookBreakdown>(INITIAL_HOOK);
  const [referenceAnalysis, setReferenceAnalysis] = useState(
    "原帖标题：「把一片热带雨林装进书桌」｜ 图文配合点击逻辑：封面用光影反差抓眼 + 标题制造「随光变色」好奇缺口，引流点击进帖。"
  );
  const [titleOptions, setTitleOptions] = useState<ImitatedTitleOption[]>(
    INITIAL_TITLE_OPTIONS
  );

  const [post, setPost] = useState<EditablePostValue>({
    title: INITIAL_TITLE_OPTIONS[0].title,
    altTitles: INITIAL_TITLE_OPTIONS.slice(1).map((t) => t.title),
    body: "周末整理书桌，把新装裱好的大蓝闪蝶胡桃木框摆在了窗边。\n\n百叶窗的光落下来那一刻，原本深邃的翅面突然泛起一层金属钴蓝色的微光——它不是印出来的颜料，而是亿万年演化出的天然物理结构色，稍微侧一点头，整片蓝色就像海面一样流动起来✨\n\n北美黑胡桃木深框做了防尘防紫外线玻璃密封，下方镶着拉丁学名黄铜铭牌。不管是摆在自己阅读角发呆欣赏，还是当生日纪念日礼物送给重要的人，都是一份不会凋谢的自然心意。\n\n🦋 温馨说明：标本源自正规人工繁育农场，非国家保护野生动物，安心收藏自然造物之美。",
    tags: ["蝴蝶标本", "大蓝闪蝶", "书房软装", "小众高级感礼物", "桌面改造"],
    coverSuggestion: "清晨自然侧逆光45°拍摄胡桃木框与尤加利叶同框，突出蝶翼金属折射",
  });

  const uploadFiles = useCallback(
    async (files: File[]) => {
      const valid = files.filter((f) => f.type.startsWith("image/"));
      if (valid.length === 0) {
        onNotify("请上传 PNG / JPG / WebP 格式的截图");
        return;
      }
      setUploading(true);
      try {
        const fd = new FormData();
        valid.slice(0, 6).forEach((f) => fd.append("files", f));
        const res = await apiRequest<{ files: Array<{ url: string }> }>(
          "/api/uploads",
          {
            method: "POST",
            body: fd,
          }
        );
        setImageUrls((prev) => {
          const withoutSample =
            prev.length === 1 && prev[0] === "/images/sample-xhs-card.jpg"
              ? []
              : prev;
          return [...withoutSample, ...res.files.map((x) => x.url)].slice(0, 6);
        });
        onNotify(`已载入 ${res.files.length} 张平台参考帖截图`);
      } catch (err) {
        onNotify((err as Error).message || "截图上传失败");
      } finally {
        setUploading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }
      const items = Array.from(e.clipboardData?.items || []);
      const imgFiles = items
        .filter((it) => it.type.startsWith("image/"))
        .map((it) => it.getAsFile())
        .filter((f): f is File => Boolean(f));
      if (imgFiles.length > 0) {
        e.preventDefault();
        void uploadFiles(imgFiles);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [uploadFiles]);

  // Step 1 + 2: Dissect title+image click-hook logic and imitate butterfly titles
  const handleAnalyzeHookAndTitles = async () => {
    if (imageUrls.length === 0) {
      onNotify("请先上传或粘贴至少 1 张平台参考帖截图");
      return;
    }
    if (!hasActiveApiKey) {
      onMissingApiKey();
      return;
    }
    setAnalyzingHook(true);
    try {
      const res = await apiRequest<{
        hookBreakdown: ScreenshotHookBreakdown;
        referenceAnalysis: string;
        titleOptions: ImitatedTitleOption[];
        titles: string[];
      }>("/api/screenshot/generate", {
        method: "POST",
        body: JSON.stringify({
          stage: "analyze_and_titles",
          imageUrls,
          originalTitle: originalTitle.trim() || undefined,
          directionNote,
        }),
      });

      setHookBreakdown(res.hookBreakdown);
      setReferenceAnalysis(res.referenceAnalysis);
      setTitleOptions(res.titleOptions);
      if (res.titles.length > 0) {
        setPost((prev) => ({
          ...prev,
          title: res.titles[0],
          altTitles: res.titles.slice(1),
        }));
      }
      onNotify("已拆解图文点击勾子逻辑并生成仿写标题，挑好标题后可点击「扩展完整文案」");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "拆解图文勾子与仿写标题失败");
      }
    } finally {
      setAnalyzingHook(false);
    }
  };

  // Step 3: Expand full Xiaohongshu copy from the selected imitated title + hook logic
  const handleExpandCopyFromTitle = async () => {
    if (!post.title.trim()) {
      onNotify("请先选定或输入一个仿写标题，再扩展正文文案");
      return;
    }
    if (!hasActiveApiKey) {
      onMissingApiKey();
      return;
    }
    setExpandingCopy(true);
    try {
      const res = await apiRequest<{
        expansion: {
          body: string;
          tags: string[];
          coverSuggestion: string;
          altTitles: string[];
        };
      }>("/api/screenshot/generate", {
        method: "POST",
        body: JSON.stringify({
          stage: "expand_copy",
          selectedTitle: post.title,
          hookBreakdown,
          referenceAnalysis,
          imageUrls: activeCoverUrl ? [activeCoverUrl] : imageUrls,
          directionNote,
        }),
      });

      const exp = res.expansion;
      setPost((prev) => ({
        ...prev,
        body: exp.body || prev.body,
        tags: exp.tags.length > 0 ? exp.tags : prev.tags,
        coverSuggestion: exp.coverSuggestion || prev.coverSuggestion,
        altTitles:
          prev.altTitles.length > 0 ? prev.altTitles : exp.altTitles || [],
      }));
      onNotify("已依据选定标题与点击勾子逻辑，扩展出完整蝴蝶标本文案");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "扩展文案失败");
      }
    } finally {
      setExpandingCopy(false);
    }
  };

  // One-click full 3-step run
  const handleGenerateFull = async () => {
    if (imageUrls.length === 0) {
      onNotify("请先上传或粘贴至少 1 张平台参考帖截图");
      return;
    }
    if (!hasActiveApiKey) {
      onMissingApiKey();
      return;
    }
    setRunningFull(true);
    try {
      const res = await apiRequest<{
        generation: {
          hookBreakdown: ScreenshotHookBreakdown;
          referenceAnalysis: string;
          titleOptions: ImitatedTitleOption[];
          titles: string[];
          body: string;
          tags: string[];
          coverSuggestion: string;
        };
      }>("/api/screenshot/generate", {
        method: "POST",
        body: JSON.stringify({
          stage: "full",
          imageUrls,
          originalTitle: originalTitle.trim() || undefined,
          directionNote,
          autoSaveDraft: false,
        }),
      });

      const gen = res.generation;
      setHookBreakdown(gen.hookBreakdown);
      setReferenceAnalysis(gen.referenceAnalysis);
      setTitleOptions(gen.titleOptions || []);
      setPost({
        title: gen.titles[0] || "蝴蝶标本种草笔记",
        altTitles: gen.titles.slice(1),
        body: gen.body,
        tags: gen.tags,
        coverSuggestion: gen.coverSuggestion,
      });
      onNotify("已完成图文勾子拆解、标题仿写与完整文案扩展");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "全流程生成失败");
      }
    } finally {
      setRunningFull(false);
    }
  };

  const handleChooseTitleOption = (chosen: string) => {
    const others = titleOptions
      .map((o) => o.title)
      .filter((t) => t !== chosen);
    setPost((prev) => ({
      ...prev,
      title: chosen,
      altTitles: others,
    }));
  };

  const handleSaveToDrafts = async () => {
    setSavingDraft(true);
    try {
      const saved = await apiRequest<DraftPost>("/api/drafts", {
        method: "POST",
        body: JSON.stringify({
          sourceModule: "screenshot",
          selectedTitle: post.title,
          alternativeTitles: post.altTitles,
          body: post.body,
          tags: post.tags,
          coverSuggestion: post.coverSuggestion || "",
          referenceImages: activeCoverUrl
            ? [activeCoverUrl, ...imageUrls.filter((u) => u !== activeCoverUrl)]
            : imageUrls,
          referenceAnalysis,
          status: "draft",
        }),
      });
      onDraftSaved(saved);
      onNotify("已保存至「草稿内容库」");
    } catch (err) {
      onNotify((err as Error).message || "保存草稿失败");
    } finally {
      setSavingDraft(false);
    }
  };

  const busy = analyzingHook || expandingCopy || runningFull || uploading;
  const previewCover =
    activeCoverUrl || photos[0]?.currentUrl || imageUrls[0];

  return (
    <div className="wb-split-studio">
      {/* Left Column: Reference Screenshot & Original Title Input */}
      <section
        className="wb-card"
        aria-label="参考帖截图与输入配置"
        style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
      >
        <div>
          <h2 style={{ fontSize: "1rem", fontWeight: 600, marginBlockEnd: "0.2rem" }}>
            上传平台参考帖截图
          </h2>
          <p className="wb-hint">
            上传想借鉴的爆款帖子截图（包含封面图与标题），支持拖拽或 <code>Ctrl+V</code> 直接粘贴。
          </p>
        </div>

        <div
          className="wb-dropzone"
          data-dragging={dragging ? "true" : "false"}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = Array.from(e.dataTransfer.files || []);
            if (dropped.length > 0) void uploadFiles(dropped);
          }}
        >
          <UploadCloud
            size={26}
            style={{ color: "var(--accent-forest)", marginBlockEnd: "0.35rem" }}
          />
          <div style={{ fontSize: "0.88rem", fontWeight: 500 }}>
            {uploading ? "正在上传参考截图..." : "点击选择或拖拽参考帖截图到这里"}
          </div>
          <div className="wb-hint">建议包含封面主图与原帖标题（支持 1–6 张）</div>
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="visually-hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) void uploadFiles(files);
              e.target.value = "";
            }}
          />
        </div>

        {imageUrls.length > 0 ? (
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span className="wb-hint">参考帖截图（{imageUrls.length}/6）</span>
              <button
                type="button"
                className="wb-btn wb-btn-ghost wb-btn-sm"
                onClick={() => setImageUrls([])}
              >
                清空图片
              </button>
            </div>
            <div className="wb-thumb-grid">
              {imageUrls.map((url, idx) => (
                <div key={`${url}-${idx}`} className="wb-thumb-item">
                  <img src={url} alt={`参考截图 ${idx + 1}`} />
                  <button
                    type="button"
                    className="wb-thumb-remove"
                    onClick={() =>
                      setImageUrls((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`移除第 ${idx + 1} 张截图`}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="wb-btn wb-btn-sm"
            onClick={() => setImageUrls(["/images/sample-xhs-card.jpg"])}
          >
            <ImagePlus size={14} />
            载入内置示范参考图体验
          </button>
        )}

        <div
          style={{
            borderBlockStart: "1px solid var(--border-hairline)",
            paddingBlockStart: "0.9rem",
          }}
        >
          <div className="wb-field">
            <label htmlFor={origTitleInputId} className="wb-label">
              <span>原帖标题（选填，留空则自动从截图识别）</span>
            </label>
            <input
              id={origTitleInputId}
              type="text"
              className="wb-input"
              value={originalTitle}
              onChange={(e) => setOriginalTitle(e.target.value)}
              placeholder="若截图未截全原帖标题，可在此手动补充..."
            />
          </div>

          <div className="wb-field" style={{ marginBlockEnd: "0.85rem" }}>
            <label htmlFor={directionInputId} className="wb-label">
              <span>本次蝴蝶标本仿写方向（选填）</span>
            </label>
            <input
              id={directionInputId}
              type="text"
              className="wb-input"
              value={directionNote}
              onChange={(e) => setDirectionNote(e.target.value)}
              placeholder="例如：主打纪念日送礼或晨光折射..."
            />
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "0.35rem",
                marginBlockStart: "0.35rem",
              }}
            >
              {DIRECTION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="wb-btn wb-btn-sm"
                  style={{ fontSize: "0.75rem", padding: "0.2rem 0.55rem", minHeight: "26px" }}
                  onClick={() => setDirectionNote(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <button
              type="button"
              id="btn-analyze-hook-titles"
              className="wb-btn wb-btn-primary"
              style={{ width: "100%", paddingBlock: "0.72rem" }}
              disabled={busy}
              onClick={() => void handleAnalyzeHookAndTitles()}
            >
              <Sparkles size={16} />
              {analyzingHook
                ? "Agent 正在拆解图文勾子并仿写标题..."
                : "步骤 1 & 2：拆解图文点击勾子并仿写标题"}
            </button>
            <button
              type="button"
              id="btn-generate-from-screenshot"
              className="wb-btn wb-btn-soft"
              style={{ width: "100%" }}
              disabled={busy}
              onClick={() => void handleGenerateFull()}
            >
              <Wand2 size={15} />
              {runningFull
                ? "正在一键拆勾子 + 仿标题 + 扩文案..."
                : "一键全流程（拆勾子 → 仿标题 → 扩展文案）"}
            </button>
          </div>
        </div>
      </section>

      {/* Right Column: 3-Step Visual Workflow */}
      <section
        aria-label="图文勾子拆解、仿写标题与文案扩展"
        style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
      >
        {/* Stage 1: Title + Image Click-Hook Synergy Breakdown */}
        <div className="wb-card wb-stage-card">
          <div className="wb-stage-header">
            <span className="wb-qa-badge">1</span>
            <div>
              <h3 style={{ fontSize: "0.96rem", fontWeight: 600 }}>
                原帖「标题 + 配图」吸引点击勾子逻辑拆解
              </h3>
              <p className="wb-hint">
                剖析封面视觉与标题文字如何打配合、勾起用户忍不住点进帖子的心理动因
              </p>
            </div>
          </div>

          {hookBreakdown.extractedTitle ? (
            <div className="wb-card-subtle" style={{ fontSize: "0.85rem", padding: "0.55rem 0.85rem" }}>
              <span className="wb-hint">识别原帖标题：</span>
              <strong>{hookBreakdown.extractedTitle}</strong>
            </div>
          ) : null}

          <div className="wb-hook-grid">
            <div className="wb-hook-cell">
              <div className="wb-hook-cell-label">封面画面钩子（图）</div>
              <p>{hookBreakdown.imageHook || "等待拆解上传的参考帖截图..."}</p>
            </div>
            <div className="wb-hook-cell">
              <div className="wb-hook-cell-label">文字诱饵钩子（标题）</div>
              <p>{hookBreakdown.titleHook || "等待拆解参考帖标题..."}</p>
            </div>
          </div>

          <div className="wb-hook-synergy">
            <div className="wb-hook-synergy-title">
              核心：图与标题配合吸引点击的勾子逻辑
            </div>
            <p>{hookBreakdown.synergyLogic}</p>
            {hookBreakdown.reusableFormula ? (
              <div className="wb-formula-bar" style={{ marginBlockStart: "0.55rem" }}>
                <strong>可复用点击公式：</strong>
                {hookBreakdown.reusableFormula}
              </div>
            ) : null}
          </div>
        </div>

        {/* Stage 2: Imitated Butterfly Specimen Titles + Trigger Stage 3 */}
        <div className="wb-card wb-stage-card">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
              flexWrap: "wrap",
            }}
          >
            <div className="wb-stage-header" style={{ margin: 0 }}>
              <span className="wb-qa-badge">2</span>
              <div>
                <h3 style={{ fontSize: "0.96rem", fontWeight: 600 }}>
                  套用勾子仿写蝴蝶标本标题
                </h3>
                <p className="wb-hint">
                  点选最心仪的一条仿写标题（也可在下方直接微调），再继而扩展正文
                </p>
              </div>
            </div>

            <button
              type="button"
              id="btn-expand-copy-from-title"
              className="wb-btn wb-btn-primary wb-btn-sm"
              disabled={busy || !post.title.trim()}
              onClick={() => void handleExpandCopyFromTitle()}
            >
              <ArrowRight size={14} />
              {expandingCopy
                ? "正在依据选定标题扩展文案..."
                : "步骤 3：依据选定标题扩展完整文案"}
            </button>
          </div>

          <div className="wb-title-options" style={{ marginBlockEnd: 0 }}>
            {titleOptions.map((opt, idx) => {
              const active = opt.title === post.title;
              return (
                <button
                  key={`${idx}-${opt.title}`}
                  type="button"
                  className="wb-title-chip"
                  style={{ flexDirection: "column", alignItems: "stretch", gap: "0.25rem" }}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleChooseTitleOption(opt.title)}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0.5rem",
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                      <span className="wb-pill wb-pill-forest">{opt.angle}</span>
                      <span>{opt.title}</span>
                    </span>
                    <span className="wb-hint">{opt.title.length}字</span>
                  </div>
                  {opt.hookMatch ? (
                    <span className="wb-hint" style={{ fontWeight: 400 }}>
                      勾子承接：{opt.hookMatch}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Stage 3: Expanded Copy Online Editor + Own Shot Preview */}
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBlockEnd: "0.55rem",
              paddingInline: "0.2rem",
              flexWrap: "wrap",
              gap: "0.5rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <span className="wb-qa-badge">3</span>
              <strong style={{ fontSize: "0.94rem" }}>
                扩展完整小红书文案 · 在线精修与实拍配图预览
              </strong>
            </div>
            <button
              type="button"
              className="wb-btn wb-btn-ghost wb-btn-sm"
              onClick={onOpenPhotoStudio}
            >
              <Wand2 size={13} />
              去「帖子配图」上传/调整我的实拍图
            </button>
          </div>

          <PostEditor
            value={post}
            onChange={setPost}
            previewImage={previewCover}
            photos={photos}
            onSelectPreviewImage={onSelectCoverUrl}
            onSaveDraft={handleSaveToDrafts}
            saving={savingDraft}
            onMissingApiKey={onMissingApiKey}
            onNotify={onNotify}
          />
        </div>
      </section>
    </div>
  );
}
