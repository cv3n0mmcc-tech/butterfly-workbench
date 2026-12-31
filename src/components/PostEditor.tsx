"use client";

import React, { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Layers,
  Plus,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { scanCompliance } from "@/lib/compliance";
import {
  apiRequest,
  formatXiaohongshuClipboard,
  shouldSubmitOnEnter,
} from "@/lib/ui-helpers";
import type {
  ImitatedTitleOption,
  PostPhoto,
  ScreenshotHookBreakdown,
} from "@/lib/types";

export interface EditablePostValue {
  title: string;
  altTitles: string[];
  body: string;
  tags: string[];
  coverSuggestion?: string;
}

interface PostEditorProps {
  value: EditablePostValue;
  onChange: (next: EditablePostValue) => void;
  hasActiveApiKey?: boolean;
  hookBreakdown?: ScreenshotHookBreakdown | null;
  complianceNote?: string;
  previewImage?: string;
  photos?: PostPhoto[];
  onSelectPreviewImage?: (url: string) => void;
  referenceAnalysis?: string;
  onSaveDraft?: () => Promise<void> | void;
  onComposeFinishedPost?: () => void;
  saveLabel?: string;
  saving?: boolean;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

const INLINE_TITLE_TWEAKS = ["更有悬念", "更像真人", "突出送礼", "15字以内"];

export function PostEditor({
  value,
  onChange,
  hasActiveApiKey = true,
  hookBreakdown,
  complianceNote,
  previewImage,
  photos,
  onSelectPreviewImage,
  referenceAnalysis,
  onSaveDraft,
  onComposeFinishedPost,
  saveLabel = "存入草稿库",
  saving = false,
  onMissingApiKey,
  onNotify,
}: PostEditorProps) {
  const titleInputId = useId();
  const bodyInputId = useId();
  const tagInputId = useId();
  const coverInputId = useId();
  const titleRefineId = useId();

  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [selectedSnippet, setSelectedSnippet] = useState("");
  const [rewritingAction, setRewritingAction] = useState<string | null>(null);

  const [showTitleAI, setShowTitleAI] = useState(false);
  const [titleRefinePrompt, setTitleRefinePrompt] = useState("");
  const [refiningTitle, setRefiningTitle] = useState(false);
  const [refinedSuggestions, setRefinedSuggestions] = useState<
    ImitatedTitleOption[]
  >([]);

  const [newTagText, setNewTagText] = useState("");
  const [copied, setCopied] = useState(false);

  const compliance = useMemo(
    () => scanCompliance(`${value.title}\n${value.body}`, complianceNote),
    [value.title, value.body, complianceNote]
  );

  const handleBodySelect = (
    e: React.SyntheticEvent<HTMLTextAreaElement, Event>
  ) => {
    const el = e.currentTarget;
    const snippet = el.value.slice(el.selectionStart, el.selectionEnd).trim();
    setSelectedSnippet(snippet);
  };

  const handleInlineRefineTitle = async (customReq?: string) => {
    const reqText = (customReq ?? titleRefinePrompt).trim();
    if (!value.title.trim()) {
      onNotify("请先填写标题再优化");
      return;
    }
    if (!reqText) {
      onNotify("请输入标题修改要求");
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
          currentTitle: value.title,
          instruction: reqText,
          hookBreakdown,
          bodyContext: value.body,
        }),
      });
      setRefinedSuggestions(res.titleOptions);
      if (res.titles.length > 0) {
        onChange({
          ...value,
          title: res.titles[0],
          altTitles: res.titles.slice(1),
        });
      }
      setTitleRefinePrompt("");
      onNotify(res.rationale || "已按要求优化标题");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "AI 修改标题失败");
      }
    } finally {
      setRefiningTitle(false);
    }
  };

  const handleAIRewrite = async (
    action: "more_natural" | "shorten" | "gift_angle" | "fix_compliance"
  ) => {
    if (!value.body.trim() && !value.title.trim()) {
      onNotify("请先输入内容再润色");
      return;
    }
    if (!hasActiveApiKey) {
      onMissingApiKey();
      return;
    }
    setRewritingAction(action);
    try {
      const res = await apiRequest<{
        rewrittenText: string;
        nextBody: string;
      }>("/api/drafts/rewrite", {
        method: "POST",
        body: JSON.stringify({
          draftTitle: value.title,
          draftBody: value.body,
          selectedText:
            action === "fix_compliance"
              ? undefined
              : selectedSnippet || undefined,
          action,
        }),
      });
      onChange({
        ...value,
        body: res.nextBody || value.body,
      });
      setSelectedSnippet("");
      onNotify(selectedSnippet ? "已完成选中片段改写" : "已完成正文润色");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "AI 润色失败");
      }
    } finally {
      setRewritingAction(null);
    }
  };

  const handleAppendCaptiveBredNote = () => {
    const suffix = compliance.captiveBredSuggestion.replace(/^[（(]|[)）]$/g, "");
    const nextBody = value.body.trim()
      ? `${value.body.trim()}\n\n🦋 ${suffix}`
      : `🦋 ${suffix}`;
    onChange({ ...value, body: nextBody });
    onNotify("已补入人工繁育说明");
  };

  const handleAddTag = () => {
    const cleaned = newTagText.replace(/^#+/, "").trim();
    if (!cleaned) return;
    if (!value.tags.includes(cleaned)) {
      onChange({ ...value, tags: [...value.tags, cleaned] });
    }
    setNewTagText("");
  };

  const handleCopyAll = async () => {
    const formatted = formatXiaohongshuClipboard({
      title: value.title,
      body: value.body,
      tags: value.tags,
    });
    if (!formatted) {
      onNotify("暂无可复制内容");
      return;
    }
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      onNotify("已复制小红书排版全文");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify("复制失败，请手动全选复制");
    }
  };

  return (
    <div className="wb-card" style={{ display: "flex", flexDirection: "column", gap: "1.1rem" }}>
      {/* Clean Header Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.75rem",
          flexWrap: "wrap",
          paddingBlockEnd: "0.85rem",
          borderBlockEnd: "1px solid var(--border-hairline)",
        }}
      >
        <div className="wb-segmented" role="group" aria-label="编辑与预览切换">
          <button
            type="button"
            aria-pressed={viewMode === "edit"}
            onClick={() => setViewMode("edit")}
          >
            <Edit3 size={13} />
            在线精修
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "preview"}
            onClick={() => setViewMode("preview")}
          >
            <Smartphone size={13} />
            手机预览
          </button>
        </div>

        {compliance.isClean ? (
          <span className="wb-pill wb-pill-forest">
            <CheckCircle2 size={12} />
            合规通过
          </span>
        ) : (
          <span className="wb-pill wb-pill-amber">
            <AlertTriangle size={12} />
            {compliance.findings.length > 0
              ? `${compliance.findings.length} 处敏感词`
              : "缺人工繁育说明"}
          </span>
        )}
      </div>

      {referenceAnalysis ? (
        <div className="wb-formula-bar">{referenceAnalysis}</div>
      ) : null}

      {viewMode === "preview" ? (
        <div style={{ paddingBlock: "0.35rem" }}>
          {photos && photos.length > 0 && onSelectPreviewImage ? (
            <div
              className="wb-chip-row"
              style={{ justifyContent: "center", marginBlockEnd: "1rem" }}
            >
              <span className="wb-hint">封面：</span>
              {photos.slice(0, 5).map((ph) => (
                <button
                  key={ph.id}
                  type="button"
                  className="wb-quiet-chip"
                  data-active={previewImage === ph.currentUrl ? "true" : "false"}
                  onClick={() => onSelectPreviewImage(ph.currentUrl)}
                >
                  <img
                    src={ph.currentUrl}
                    alt={ph.title}
                    style={{
                      width: "16px",
                      height: "16px",
                      objectFit: "cover",
                      borderRadius: "3px",
                    }}
                  />
                  {ph.title.slice(0, 10)}
                </button>
              ))}
            </div>
          ) : null}

          <div className="wb-phone-preview">
            <div className="wb-phone-cover">
              {previewImage ? (
                <img src={previewImage} alt="小红书封面预览" />
              ) : (
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--ink-muted)",
                    fontSize: "0.82rem",
                  }}
                >
                  暂未上传帖子配图
                </div>
              )}
            </div>
            <div className="wb-phone-body">
              <div className="wb-phone-title">
                {value.title || "（未填写标题）"}
              </div>
              <div className="wb-phone-text">
                {value.body || "（未填写正文）"}
              </div>
              {value.tags.length > 0 ? (
                <div className="wb-phone-tags">
                  {value.tags.map((t) => (
                    <span key={t}>#{t}</span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Headline + Inline AI Title Optimizer */}
          <div>
            <div className="wb-label" style={{ marginBlockEnd: "0.2rem" }}>
              <label htmlFor={titleInputId}>标题</label>
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                <span
                  className="wb-hint"
                  style={{
                    color:
                      value.title.length > 20
                        ? "var(--accent-amber)"
                        : "var(--ink-muted)",
                  }}
                >
                  {value.title.length}/20 字
                </span>
                <button
                  type="button"
                  className={`wb-btn wb-btn-sm ${
                    showTitleAI ? "wb-btn-soft" : "wb-btn-ghost"
                  }`}
                  onClick={() => setShowTitleAI((v) => !v)}
                >
                  <Sparkles size={13} />
                  AI 改标题
                </button>
              </div>
            </div>

            <input
              id={titleInputId}
              name="postTitle"
              type="text"
              className="wb-hero-title-input"
              style={{ fontSize: "1.12rem" }}
              value={value.title}
              onChange={(e) => onChange({ ...value, title: e.target.value })}
              placeholder="输入小红书标题..."
            />

            {showTitleAI ? (
              <div style={{ marginBlockStart: "0.75rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <label htmlFor={titleRefineId} className="visually-hidden">
                  输入 AI 优化标题要求
                </label>
                <div className="wb-ai-dock">
                  <Sparkles size={14} style={{ color: "var(--accent-forest)", flexShrink: 0 }} />
                  <input
                    id={titleRefineId}
                    type="text"
                    value={titleRefinePrompt}
                    onChange={(e) => setTitleRefinePrompt(e.target.value)}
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
                        void handleInlineRefineTitle();
                      }
                    }}
                    placeholder="输入修改要求（如：更抓人、缩短到15字内、突出送礼）..."
                  />
                  <button
                    type="button"
                    className="wb-btn wb-btn-primary wb-btn-sm"
                    disabled={refiningTitle}
                    onClick={() => void handleInlineRefineTitle()}
                  >
                    {refiningTitle ? "优化中..." : "优化"}
                  </button>
                </div>

                <div className="wb-chip-row">
                  {INLINE_TITLE_TWEAKS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      className="wb-quiet-chip"
                      disabled={refiningTitle}
                      onClick={() => void handleInlineRefineTitle(chip)}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {refinedSuggestions.length > 0 ? (
                  <div className="wb-title-list">
                    {refinedSuggestions.map((opt, idx) => (
                      <button
                        key={`${idx}-${opt.title}`}
                        type="button"
                        className="wb-title-row"
                        style={{ padding: "0.45rem 0.6rem" }}
                        data-active={opt.title === value.title ? "true" : "false"}
                        onClick={() =>
                          onChange({
                            ...value,
                            title: opt.title,
                            altTitles: refinedSuggestions
                              .map((x) => x.title)
                              .filter((t) => t !== opt.title),
                          })
                        }
                      >
                        <span className="wb-title-row-main" style={{ fontSize: "0.86rem" }}>
                          {opt.title}
                        </span>
                        <span className="wb-hint">{opt.angle}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Body Textarea + Quiet Inline Polish Row */}
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.5rem",
                flexWrap: "wrap",
                marginBlockEnd: "0.45rem",
              }}
            >
              <label htmlFor={bodyInputId} className="wb-label" style={{ margin: 0 }}>
                <span>
                  {selectedSnippet
                    ? `已划选 ${selectedSnippet.length} 字（点右侧可局部改写）`
                    : "正文"}
                </span>
              </label>

              <div className="wb-chip-row">
                <button
                  type="button"
                  className="wb-quiet-chip"
                  disabled={Boolean(rewritingAction)}
                  onClick={() => void handleAIRewrite("more_natural")}
                >
                  <Sparkles size={11} />
                  {rewritingAction === "more_natural" ? "润色中..." : "更自然"}
                </button>
                <button
                  type="button"
                  className="wb-quiet-chip"
                  disabled={Boolean(rewritingAction)}
                  onClick={() => void handleAIRewrite("shorten")}
                >
                  {rewritingAction === "shorten" ? "精简中..." : "精简"}
                </button>
                <button
                  type="button"
                  className="wb-quiet-chip"
                  disabled={Boolean(rewritingAction)}
                  onClick={() => void handleAIRewrite("gift_angle")}
                >
                  {rewritingAction === "gift_angle" ? "改写中..." : "强化送礼"}
                </button>
              </div>
            </div>

            <textarea
              id={bodyInputId}
              name="postBody"
              rows={9}
              className="wb-textarea"
              value={value.body}
              onChange={(e) => onChange({ ...value, body: e.target.value })}
              onSelect={handleBodySelect}
              placeholder="在这里编辑小红书正文（划选任意句子可局部 AI 改写）..."
            />
          </div>

          {/* Compliance Alert (Only When Needed) */}
          {!compliance.isClean ? (
            <div
              className="wb-card-subtle"
              style={{
                backgroundColor:
                  compliance.findings.length > 0
                    ? "var(--danger-soft)"
                    : "var(--accent-amber-soft)",
                display: "flex",
                flexDirection: "column",
                gap: "0.45rem",
                fontSize: "0.81rem",
              }}
            >
              {compliance.findings.map((f) => (
                <div key={`${f.category}-${f.matchedText}`}>
                  <strong style={{ color: "var(--danger-coral)" }}>
                    「{f.matchedText}」
                  </strong>
                  {f.reason}（{f.suggestion}）
                </div>
              ))}
              <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                {!compliance.hasCaptiveBredNote && value.body.trim() ? (
                  <button
                    type="button"
                    className="wb-btn wb-btn-sm"
                    onClick={handleAppendCaptiveBredNote}
                  >
                    <ShieldCheck size={13} />
                    补入人工繁育说明
                  </button>
                ) : null}
                {compliance.findings.length > 0 ? (
                  <button
                    type="button"
                    className="wb-btn wb-btn-sm"
                    disabled={Boolean(rewritingAction)}
                    onClick={() => void handleAIRewrite("fix_compliance")}
                  >
                    <ShieldCheck size={13} />
                    AI 清理违禁词
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Clean Hashtags Row */}
          <div>
            <div className="wb-chip-row" style={{ marginBlockEnd: "0.45rem" }}>
              {value.tags.map((tag) => (
                <span key={tag} className="wb-pill wb-pill-forest">
                  #{tag}
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...value,
                        tags: value.tags.filter((t) => t !== tag),
                      })
                    }
                    style={{
                      border: "none",
                      background: "transparent",
                      padding: 0,
                      cursor: "pointer",
                      display: "inline-flex",
                      color: "inherit",
                    }}
                    aria-label={`移除标签 ${tag}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                <label htmlFor={tagInputId} className="visually-hidden">
                  新增话题标签
                </label>
                <input
                  id={tagInputId}
                  type="text"
                  className="wb-input"
                  style={{ width: "148px", paddingBlock: "0.24rem", fontSize: "0.78rem" }}
                  value={newTagText}
                  onChange={(e) => setNewTagText(e.target.value)}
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
                      handleAddTag();
                    }
                  }}
                  placeholder="+ 添加话题回车"
                />
                {newTagText.trim() ? (
                  <button
                    type="button"
                    className="wb-btn wb-btn-ghost wb-btn-sm"
                    onClick={handleAddTag}
                  >
                    <Plus size={13} />
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Subtle Cover Note */}
          <details>
            <summary className="wb-hint" style={{ cursor: "pointer" }}>
              配图构图建议{value.coverSuggestion ? `：${value.coverSuggestion.slice(0, 28)}…` : "（点击填写）"}
            </summary>
            <div style={{ marginBlockStart: "0.45rem" }}>
              <label htmlFor={coverInputId} className="visually-hidden">
                配图构图建议
              </label>
              <input
                id={coverInputId}
                type="text"
                className="wb-input"
                value={value.coverSuggestion || ""}
                onChange={(e) =>
                  onChange({ ...value, coverSuggestion: e.target.value })
                }
                placeholder="例如：窗边侧逆光斜拍胡桃木框与蝶翼折射..."
              />
            </div>
          </details>
        </>
      )}

      {/* Clean Footer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: "0.55rem",
          flexWrap: "wrap",
          paddingBlockStart: "0.85rem",
          borderBlockStart: "1px solid var(--border-hairline)",
        }}
      >
        <button type="button" className="wb-btn" onClick={() => void handleCopyAll()}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "已复制" : "复制全文"}
        </button>
        {onSaveDraft ? (
          <button
            type="button"
            className={`wb-btn ${onComposeFinishedPost ? "" : "wb-btn-primary"}`}
            disabled={saving}
            onClick={onSaveDraft}
          >
            <Save size={14} />
            {saving ? "保存中..." : saveLabel}
          </button>
        ) : null}
        {onComposeFinishedPost ? (
          <button
            type="button"
            className="wb-btn wb-btn-primary"
            onClick={onComposeFinishedPost}
          >
            <Layers size={14} />
            合成成品文案
          </button>
        ) : null}
      </div>
    </div>
  );
}
