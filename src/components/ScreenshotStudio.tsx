"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Sparkles,
  UploadCloud,
  Wand2,
  X,
} from "lucide-react";
import { type ComposeFinishedPostSeed } from "./ComposeFinishedPostDialog";
import { type EditablePostValue, PostEditor } from "./PostEditor";
import {
  apiRequest,
  clearStoredState,
  readStoredState,
  shouldSubmitOnEnter,
  writeStoredState,
} from "@/lib/ui-helpers";
import type {
  DraftPost,
  ImitatedTitleOption,
  PostPhoto,
  ScreenshotHookBreakdown,
} from "@/lib/types";

interface ScreenshotStudioProps {
  isActive: boolean;
  photos: PostPhoto[];
  hasActiveApiKey: boolean;
  activeCoverUrl?: string;
  onSelectCoverUrl: (url: string) => void;
  onOpenPhotoStudio: () => void;
  onDraftSaved: (draft: DraftPost) => void;
  onComposeFinishedPost: (seed: ComposeFinishedPostSeed) => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

type StudioStep = 1 | 2 | 3;

const SCREENSHOT_CACHE_KEY = "butterfly-wb:screenshot-studio:v2";

interface CachedScreenshotWorkspace {
  step: StudioStep;
  imageUrls: string[];
  originalTitle: string;
  directionNote: string;
  hookBreakdown: ScreenshotHookBreakdown;
  referenceAnalysis: string;
  titleOptions: ImitatedTitleOption[];
  refineInstruction: string;
  refineRationale: string;
  post: EditablePostValue;
}

const DIRECTION_CHIPS = [
  "书房光影氛围",
  "小众高级感送礼",
  "结构色博物科普",
  "乔迁玄关装饰",
];

const TITLE_TWEAK_CHIPS = [
  "更有悬念反差",
  "更像真人随手分享",
  "突出送礼不撞款",
  "精简到15字以内",
];

const EMPTY_HOOK: ScreenshotHookBreakdown = {
  extractedTitle: "",
  imageHook: "",
  titleHook: "",
  synergyLogic: "",
  reusableFormula: "",
};

const EMPTY_POST: EditablePostValue = {
  title: "",
  altTitles: [],
  body: "",
  tags: ["蝴蝶标本"],
  coverSuggestion: "",
};

export function ScreenshotStudio({
  isActive,
  photos,
  hasActiveApiKey,
  activeCoverUrl,
  onSelectCoverUrl,
  onOpenPhotoStudio,
  onDraftSaved,
  onComposeFinishedPost,
  onMissingApiKey,
  onNotify,
}: ScreenshotStudioProps) {
  const fileInputId = useId();
  const origTitleId = useId();
  const directionId = useId();
  const heroTitleId = useId();
  const refineInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedRef = useRef(false);

  const [step, setStep] = useState<StudioStep>(1);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [originalTitle, setOriginalTitle] = useState("");
  const [directionNote, setDirectionNote] = useState("");

  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [analyzingHook, setAnalyzingHook] = useState(false);
  const [refiningTitle, setRefiningTitle] = useState(false);
  const [expandingCopy, setExpandingCopy] = useState(false);
  const [runningFull, setRunningFull] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  const [hookBreakdown, setHookBreakdown] =
    useState<ScreenshotHookBreakdown>(EMPTY_HOOK);
  const [referenceAnalysis, setReferenceAnalysis] = useState("");
  const [titleOptions, setTitleOptions] = useState<ImitatedTitleOption[]>([]);
  const [refineInstruction, setRefineInstruction] = useState("");
  const [refineRationale, setRefineRationale] = useState("");
  const [post, setPost] = useState<EditablePostValue>(EMPTY_POST);

  // Restore cached workspace from localStorage after mount (SSR hydration-safe)
  useEffect(() => {
    const cached = readStoredState<Partial<CachedScreenshotWorkspace>>(
      SCREENSHOT_CACHE_KEY
    );
    if (cached) {
      if (cached.step === 1 || cached.step === 2 || cached.step === 3) {
        setStep(cached.step);
      }
      if (Array.isArray(cached.imageUrls)) {
        setImageUrls(
          cached.imageUrls.filter((u) => u && u !== "/images/sample-xhs-card.jpg")
        );
      }
      if (typeof cached.originalTitle === "string") {
        setOriginalTitle(cached.originalTitle);
      }
      if (typeof cached.directionNote === "string") {
        setDirectionNote(cached.directionNote);
      }
      if (cached.hookBreakdown) setHookBreakdown(cached.hookBreakdown);
      if (typeof cached.referenceAnalysis === "string") {
        setReferenceAnalysis(cached.referenceAnalysis);
      }
      if (Array.isArray(cached.titleOptions)) {
        setTitleOptions(cached.titleOptions);
      }
      if (typeof cached.refineInstruction === "string") {
        setRefineInstruction(cached.refineInstruction);
      }
      if (typeof cached.refineRationale === "string") {
        setRefineRationale(cached.refineRationale);
      }
      if (cached.post) setPost(cached.post);
    }
    hydratedRef.current = true;
  }, []);

  // Auto-persist workspace changes to localStorage so reload never loses edits
  useEffect(() => {
    if (!hydratedRef.current) return;
    writeStoredState<CachedScreenshotWorkspace>(SCREENSHOT_CACHE_KEY, {
      step,
      imageUrls,
      originalTitle,
      directionNote,
      hookBreakdown,
      referenceAnalysis,
      titleOptions,
      refineInstruction,
      refineRationale,
      post,
    });
  }, [
    step,
    imageUrls,
    originalTitle,
    directionNote,
    hookBreakdown,
    referenceAnalysis,
    titleOptions,
    refineInstruction,
    refineRationale,
    post,
  ]);

  const handleResetWorkspace = () => {
    clearStoredState(SCREENSHOT_CACHE_KEY);
    setStep(1);
    setImageUrls([]);
    setOriginalTitle("");
    setDirectionNote("");
    setHookBreakdown(EMPTY_HOOK);
    setReferenceAnalysis("");
    setTitleOptions([]);
    setRefineInstruction("");
    setRefineRationale("");
    setPost(EMPTY_POST);
    onNotify("已清空工作区，请上传新的帖子截图");
  };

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
        setImageUrls((prev) =>
          [...prev, ...res.files.map((x) => x.url)].slice(0, 6)
        );
        onNotify(`已上传 ${res.files.length} 张参考截图`);
      } catch (err) {
        onNotify((err as Error).message || "截图上传失败");
      } finally {
        setUploading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    if (!isActive) return;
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
  }, [isActive, uploadFiles]);

  // Step 1 -> Step 2: Dissect click-hook logic and imitate titles
  const handleAnalyzeHookAndTitles = async () => {
    if (imageUrls.length === 0) {
      onNotify("请先上传至少 1 张平台参考帖截图");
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
      setRefineRationale("");
      if (res.titles.length > 0) {
        setPost((prev) => ({
          ...prev,
          title: res.titles[0],
          altTitles: res.titles.slice(1),
        }));
      }
      setStep(2);
      onNotify("已拆解图文勾子并生成仿写标题，可继续让 AI 调优标题");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "拆解与仿写标题失败");
      }
    } finally {
      setAnalyzingHook(false);
    }
  };

  // Step 2: Iteratively optimize generated title with AI
  const handleRefineTitle = async (customInstruction?: string) => {
    const reqText = (customInstruction ?? refineInstruction).trim();
    if (!post.title.trim()) {
      onNotify("请先输入或选定一个标题");
      return;
    }
    if (!reqText) {
      onNotify("请输入标题修改要求，或点选下方快捷方向");
      return;
    }
    if (!hasActiveApiKey) {
      onMissingApiKey();
      return;
    }
    setRefiningTitle(true);
    try {
      const res = await apiRequest<{
        rationale: string;
        titleOptions: ImitatedTitleOption[];
        titles: string[];
      }>("/api/titles/refine", {
        method: "POST",
        body: JSON.stringify({
          currentTitle: post.title,
          instruction: reqText,
          hookBreakdown,
        }),
      });
      if (res.titleOptions.length > 0) {
        setTitleOptions(res.titleOptions);
        setPost((prev) => ({
          ...prev,
          title: res.titles[0] || prev.title,
          altTitles: res.titles.slice(1),
        }));
      }
      setRefineRationale(res.rationale);
      setRefineInstruction("");
      onNotify("已按要求生成新一轮优化标题");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "AI 优化标题失败");
      }
    } finally {
      setRefiningTitle(false);
    }
  };

  // Step 2 -> Step 3: Expand full Xiaohongshu copy from chosen title
  const handleExpandCopyFromTitle = async () => {
    if (!post.title.trim()) {
      onNotify("请先选定一个标题再扩展正文");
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
      setStep(3);
      onNotify("已基于选定标题扩展完整小红书文案");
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

  // One-click full run (Step 1 -> Step 3)
  const handleGenerateFull = async () => {
    if (imageUrls.length === 0) {
      onNotify("请先上传至少 1 张平台参考帖截图");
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
      setStep(3);
      onNotify("已完成勾子拆解、仿写标题与完整文案扩展");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "一键生成失败");
      }
    } finally {
      setRunningFull(false);
    }
  };

  const handleChooseTitle = (chosen: string) => {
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
      onNotify("已存入草稿库");
    } catch (err) {
      onNotify((err as Error).message || "保存草稿失败");
    } finally {
      setSavingDraft(false);
    }
  };

  const busy =
    analyzingHook || refiningTitle || expandingCopy || runningFull || uploading;
  const previewCover =
    activeCoverUrl || photos[0]?.currentUrl || imageUrls[0];

  return (
    <div>
      {/* Minimal 3-Step Focus Stepper */}
      <nav className="wb-stepper" aria-label="截图仿写步骤">
        <button
          type="button"
          id="step-tab-1"
          className="wb-step-btn"
          data-active={step === 1 ? "true" : "false"}
          data-done={step > 1 ? "true" : "false"}
          onClick={() => setStep(1)}
        >
          <span className="wb-step-num">01</span>
          <span>上传参考帖</span>
        </button>
        <span className="wb-step-line" aria-hidden="true" />
        <button
          type="button"
          id="step-tab-2"
          className="wb-step-btn"
          data-active={step === 2 ? "true" : "false"}
          data-done={step > 2 ? "true" : "false"}
          onClick={() => setStep(2)}
        >
          <span className="wb-step-num">02</span>
          <span>勾子与标题优化</span>
        </button>
        <span className="wb-step-line" aria-hidden="true" />
        <button
          type="button"
          id="step-tab-3"
          className="wb-step-btn"
          data-active={step === 3 ? "true" : "false"}
          onClick={() => setStep(3)}
        >
          <span className="wb-step-num">03</span>
          <span>扩展正文成稿</span>
        </button>
        <button
          type="button"
          id="btn-reset-screenshot-studio"
          className="wb-btn wb-btn-ghost wb-btn-sm"
          style={{ marginInlineStart: "0.65rem", color: "var(--ink-muted)" }}
          title="清空缓存并重新开始一篇仿写"
          onClick={handleResetWorkspace}
        >
          <RotateCcw size={13} />
          新建仿写
        </button>
      </nav>

      {/* ==================== STEP 1: UPLOAD REFERENCE ==================== */}
      {step === 1 ? (
        <div className="wb-focus-shell">
          <section className="wb-card" aria-label="上传参考帖截图">
            <div style={{ marginBlockEnd: "1.1rem" }}>
              <h3
                style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "1.1rem",
                  fontWeight: 600,
                  marginBlockEnd: "0.25rem",
                }}
              >
                上传爆款帖子截图
              </h3>
              <p className="wb-hint">
                拖拽、选择或直接按 <code>Ctrl+V</code> 粘贴参考帖截图，AI 将拆解「图 + 标题」的点击勾子逻辑。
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
                size={24}
                style={{ color: "var(--accent-forest)", marginBlockEnd: "0.4rem" }}
              />
              <div style={{ fontSize: "0.9rem", fontWeight: 500 }}>
                {uploading ? "正在上传..." : "点击上传或拖拽参考帖截图"}
              </div>
              <div className="wb-hint" style={{ marginBlockStart: "0.2rem" }}>
                PNG / JPG / WebP · 最多 6 张
              </div>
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
              <div style={{ marginBlockStart: "1rem" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBlockEnd: "0.5rem",
                  }}
                >
                  <span className="wb-hint">已上传 {imageUrls.length} 张</span>
                  <button
                    type="button"
                    className="wb-btn wb-btn-ghost wb-btn-sm"
                    onClick={() => setImageUrls([])}
                  >
                    清空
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
                          setImageUrls((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label={`移除第 ${idx + 1} 张`}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <hr className="wb-divider" />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div className="wb-field" style={{ marginBlockEnd: 0 }}>
                <label htmlFor={origTitleId} className="wb-label">
                  <span>原帖标题（选填）</span>
                </label>
                <input
                  id={origTitleId}
                  type="text"
                  className="wb-input"
                  value={originalTitle}
                  onChange={(e) => setOriginalTitle(e.target.value)}
                  placeholder="留空则从截图自动识别"
                />
              </div>

              <div className="wb-field" style={{ marginBlockEnd: 0 }}>
                <label htmlFor={directionId} className="wb-label">
                  <span>仿写切入方向（选填）</span>
                </label>
                <input
                  id={directionId}
                  type="text"
                  className="wb-input"
                  value={directionNote}
                  onChange={(e) => setDirectionNote(e.target.value)}
                  placeholder="如：纪念日送礼或晨光折射"
                />
              </div>
            </div>

            <div className="wb-chip-row" style={{ marginBlockStart: "0.65rem" }}>
              {DIRECTION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="wb-quiet-chip"
                  data-active={directionNote === chip ? "true" : "false"}
                  onClick={() =>
                    setDirectionNote(directionNote === chip ? "" : chip)
                  }
                >
                  {chip}
                </button>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.75rem",
                marginBlockStart: "1.5rem",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                id="btn-generate-from-screenshot"
                className="wb-btn wb-btn-ghost wb-btn-sm"
                disabled={busy}
                onClick={() => void handleGenerateFull()}
              >
                <Wand2 size={14} />
                {runningFull ? "正在一键出全稿..." : "跳过微调，直接一步出全稿"}
              </button>

              <button
                type="button"
                id="btn-analyze-hook-titles"
                className="wb-btn wb-btn-primary"
                disabled={busy}
                onClick={() => void handleAnalyzeHookAndTitles()}
              >
                <Sparkles size={15} />
                {analyzingHook
                  ? "正在拆解图文勾子..."
                  : "拆解点击勾子并仿写标题"}
                <ArrowRight size={15} />
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {/* ==================== STEP 2: HOOK & AI TITLE REFINEMENT ==================== */}
      {step === 2 ? (
        <div className="wb-focus-with-rail">
          {/* Quiet Reference Rail */}
          <aside className="wb-rail-sticky" aria-label="参考原帖">
            <div className="wb-card" style={{ padding: "0.85rem" }}>
              <div
                style={{
                  aspectRatio: "3 / 4",
                  borderRadius: "var(--radius-sm)",
                  overflow: "hidden",
                  backgroundColor: "var(--bg-subtle)",
                  border: imageUrls[0] ? "none" : "1px dashed var(--border-subtle)",
                  marginBlockEnd: "0.65rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: imageUrls[0] ? 0 : "1rem",
                  textAlign: "center",
                }}
              >
                {imageUrls[0] ? (
                  <img
                    src={imageUrls[0]}
                    alt="参考原帖截图"
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                ) : (
                  <span className="wb-hint" style={{ fontSize: "0.78rem", lineHeight: 1.5 }}>
                    尚未上传参考帖截图
                  </span>
                )}
              </div>
              {hookBreakdown.extractedTitle ? (
                <p className="wb-hint" style={{ lineHeight: 1.5, marginBlockEnd: "0.55rem" }}>
                  原题：{hookBreakdown.extractedTitle}
                </p>
              ) : null}
              <button
                type="button"
                className="wb-btn wb-btn-ghost wb-btn-sm"
                style={{ width: "100%" }}
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={13} />
                {imageUrls[0] ? "更换参考截图" : "去上传帖子截图"}
              </button>
            </div>
          </aside>

          {/* Focal Sheet: Hook Summary + Hero Title + AI Iterative Refinement */}
          <section className="wb-card" aria-label="图文勾子与AI标题优化">
            {/* Concise Click-Hook Logic */}
            <div className="wb-hook-summary">
              <div className="wb-section-kicker">图文配合点击勾子</div>
              {hookBreakdown.synergyLogic ? (
                <>
                  <p className="wb-hook-lead">{hookBreakdown.synergyLogic}</p>
                  {hookBreakdown.reusableFormula ? (
                    <div className="wb-formula-line">
                      公式：{hookBreakdown.reusableFormula}
                    </div>
                  ) : null}
                  {hookBreakdown.imageHook || hookBreakdown.titleHook ? (
                    <details style={{ marginBlockStart: "0.2rem" }}>
                      <summary
                        className="wb-hint"
                        style={{ cursor: "pointer", userSelect: "none" }}
                      >
                        展开画面钩子与标题钩子细分
                      </summary>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "0.85rem",
                          marginBlockStart: "0.6rem",
                          fontSize: "0.82rem",
                          color: "var(--ink-secondary)",
                        }}
                      >
                        <div>
                          <div className="wb-hint" style={{ marginBlockEnd: "0.15rem" }}>
                            画面钩子（图）
                          </div>
                          {hookBreakdown.imageHook}
                        </div>
                        <div>
                          <div className="wb-hint" style={{ marginBlockEnd: "0.15rem" }}>
                            文字钩子（标题）
                          </div>
                          {hookBreakdown.titleHook}
                        </div>
                      </div>
                    </details>
                  ) : null}
                </>
              ) : (
                <p className="wb-hint" style={{ lineHeight: 1.65 }}>
                  请先在步骤 01 上传您的参考帖截图并点击「拆解点击勾子并仿写标题」，此处将展示图文配合的点击勾子逻辑。
                </p>
              )}
            </div>

            {/* Hero Main Title + AI Title Refinement Dock */}
            <div style={{ paddingBlock: "1.35rem" }}>
              <div className="wb-label" style={{ marginBlockEnd: "0.3rem" }}>
                <label htmlFor={heroTitleId}>当前仿写主标题（可直接修改，或让 AI 继续优化）</label>
                <span
                  className="wb-hint"
                  style={{
                    color:
                      post.title.length > 20
                        ? "var(--accent-amber)"
                        : "var(--ink-muted)",
                  }}
                >
                  {post.title.length} / 20 字
                </span>
              </div>
              <input
                id={heroTitleId}
                type="text"
                className="wb-hero-title-input"
                value={post.title}
                onChange={(e) =>
                  setPost((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="输入或点击下方标题..."
              />

              {/* AI Iterative Title Optimization Dock */}
              <div style={{ marginBlockStart: "1rem" }}>
                <label htmlFor={refineInputId} className="visually-hidden">
                  输入要求让 AI 继续修改优化标题
                </label>
                <div className="wb-ai-dock">
                  <Sparkles
                    size={15}
                    style={{ color: "var(--accent-forest)", flexShrink: 0 }}
                  />
                  <input
                    id={refineInputId}
                    type="text"
                    value={refineInstruction}
                    onChange={(e) => setRefineInstruction(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        shouldSubmitOnEnter({
                          key: e.key,
                          shiftKey: e.shiftKey,
                          isComposing: e.nativeEvent.isComposing,
                          keyCode: e.nativeEvent.keyCode,
                        })
                      ) {
                        e.preventDefault();
                        void handleRefineTitle();
                      }
                    }}
                    placeholder="告诉 AI 如何继续改这个标题（如：更有悬念、改成送闺蜜礼物、15字以内）..."
                  />
                  <button
                    type="button"
                    id="btn-refine-title-ai"
                    className="wb-btn wb-btn-primary wb-btn-sm"
                    disabled={busy}
                    onClick={() => void handleRefineTitle()}
                  >
                    {refiningTitle ? "优化中..." : "AI 优化标题"}
                  </button>
                </div>

                <div className="wb-chip-row" style={{ marginBlockStart: "0.55rem" }}>
                  <span className="wb-hint">快捷微调：</span>
                  {TITLE_TWEAK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      className="wb-quiet-chip"
                      disabled={busy}
                      onClick={() => void handleRefineTitle(chip)}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {refineRationale ? (
                  <p
                    className="wb-formula-line"
                    style={{ marginBlockStart: "0.6rem", fontSize: "0.8rem" }}
                  >
                    AI 优化思路：{refineRationale}
                  </p>
                ) : null}
              </div>
            </div>

            <hr className="wb-divider" style={{ marginBlock: "0.25rem 1rem" }} />

            {/* Clean Candidate Title List */}
            <div>
              <div className="wb-section-kicker" style={{ marginBlockEnd: "0.5rem" }}>
                备选标题（点击选用，可继续让 AI 迭代）
              </div>
              {titleOptions.length > 0 ? (
                <div className="wb-title-list">
                  {titleOptions.map((opt, idx) => {
                    const active = opt.title === post.title;
                    return (
                      <button
                        key={`${idx}-${opt.title}`}
                        type="button"
                        className="wb-title-row"
                        data-active={active ? "true" : "false"}
                        onClick={() => handleChooseTitle(opt.title)}
                      >
                        <div>
                          <div className="wb-title-row-main">
                            {opt.title}
                          </div>
                          {opt.hookMatch ? (
                            <div className="wb-title-row-note">
                              {opt.angle} · {opt.hookMatch}
                            </div>
                          ) : null}
                        </div>
                        <span className="wb-hint" style={{ flexShrink: 0 }}>
                          {opt.title.length}字
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="wb-hint" style={{ lineHeight: 1.65 }}>
                  完成步骤 01 拆解后，AI 生成的仿写备选标题会显示在这里；您也可以直接在上方输入标题并让 AI 继续优化。
                </p>
              )}
            </div>

            {/* Step 2 Footer Action */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBlockStart: "1.5rem",
                paddingBlockStart: "1.1rem",
                borderBlockStart: "1px solid var(--border-hairline)",
                gap: "0.75rem",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="wb-btn wb-btn-ghost wb-btn-sm"
                disabled={busy || imageUrls.length === 0}
                onClick={() => void handleAnalyzeHookAndTitles()}
              >
                重新拆解原帖
              </button>

              <button
                type="button"
                id="btn-expand-copy-from-title"
                className="wb-btn wb-btn-primary"
                disabled={busy || !post.title.trim()}
                onClick={() => void handleExpandCopyFromTitle()}
              >
                {expandingCopy
                  ? "正在基于此标题扩展文案..."
                  : "下一步：基于此标题扩展文案"}
                <ArrowRight size={15} />
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {/* ==================== STEP 3: EXPANDED COPY & PREVIEW ==================== */}
      {step === 3 ? (
        <div className="wb-focus-with-rail">
          {/* Quiet Left Rail */}
          <aside className="wb-rail-sticky" aria-label="步骤导航与配图入口">
            <div className="wb-card" style={{ padding: "0.95rem", display: "flex", flexDirection: "column", gap: "0.65rem" }}>
              <div className="wb-section-kicker">参考与配图</div>
              <div
                style={{
                  aspectRatio: "3 / 4",
                  borderRadius: "var(--radius-sm)",
                  overflow: "hidden",
                  backgroundColor: "var(--bg-subtle)",
                  border: previewCover ? "none" : "1px dashed var(--border-subtle)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: previewCover ? 0 : "1rem",
                  textAlign: "center",
                }}
              >
                {previewCover ? (
                  <img
                    src={previewCover}
                    alt="当前封面预览"
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                ) : (
                  <span className="wb-hint" style={{ fontSize: "0.78rem", lineHeight: 1.5 }}>
                    暂未上传帖子配图
                  </span>
                )}
              </div>
              <button
                type="button"
                className="wb-btn wb-btn-soft wb-btn-sm"
                style={{ width: "100%" }}
                onClick={onOpenPhotoStudio}
              >
                <Wand2 size={13} />
                去调整实拍配图
              </button>
              <button
                type="button"
                className="wb-btn wb-btn-ghost wb-btn-sm"
                style={{ width: "100%" }}
                onClick={() => setStep(2)}
              >
                <ArrowLeft size={13} />
                返回勾子与标题优化
              </button>
            </div>
          </aside>

          {/* Focal Document Editor */}
          <section aria-label="扩展正文精修与预览">
            <PostEditor
              value={post}
              onChange={setPost}
              hasActiveApiKey={hasActiveApiKey}
              hookBreakdown={hookBreakdown}
              previewImage={previewCover}
              photos={photos}
              onSelectPreviewImage={onSelectCoverUrl}
              onSaveDraft={handleSaveToDrafts}
              onComposeFinishedPost={() =>
                onComposeFinishedPost({
                  sourceModule: "screenshot",
                  title: post.title,
                  body: post.body,
                  tags: post.tags,
                  preselectedUrls: activeCoverUrl
                    ? [activeCoverUrl]
                    : photos[0]
                    ? [photos[0].currentUrl]
                    : [],
                })
              }
              saving={savingDraft}
              onMissingApiKey={onMissingApiKey}
              onNotify={onNotify}
            />
          </section>
        </div>
      ) : null}
    </div>
  );
}
