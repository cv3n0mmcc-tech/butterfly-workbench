"use client";

import React, { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Plus,
  RefreshCw,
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

import type { PostPhoto } from "@/lib/types";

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
  complianceNote?: string;
  previewImage?: string;
  photos?: PostPhoto[];
  onSelectPreviewImage?: (url: string) => void;
  referenceAnalysis?: string;
  onSaveDraft?: () => Promise<void> | void;
  saveLabel?: string;
  saving?: boolean;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

export function PostEditor({
  value,
  onChange,
  complianceNote,
  previewImage,
  photos,
  onSelectPreviewImage,
  referenceAnalysis,
  onSaveDraft,
  saveLabel = "存入草稿内容库",
  saving = false,
  onMissingApiKey,
  onNotify,
}: PostEditorProps) {
  const titleInputId = useId();
  const bodyInputId = useId();
  const tagInputId = useId();
  const coverInputId = useId();

  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [selectedSnippet, setSelectedSnippet] = useState("");
  const [rewritingAction, setRewritingAction] = useState<string | null>(null);
  const [newTagText, setNewTagText] = useState("");
  const [copied, setCopied] = useState(false);

  const compliance = useMemo(
    () => scanCompliance(`${value.title}\n${value.body}`, complianceNote),
    [value.title, value.body, complianceNote]
  );

  const allTitleCandidates = useMemo(() => {
    const set = new Set<string>();
    if (value.title.trim()) set.add(value.title.trim());
    for (const t of value.altTitles || []) {
      if (t.trim()) set.add(t.trim());
    }
    return Array.from(set);
  }, [value.title, value.altTitles]);

  const handleSelectTitle = (chosen: string) => {
    const others = allTitleCandidates.filter((t) => t !== chosen);
    onChange({
      ...value,
      title: chosen,
      altTitles: others,
    });
  };

  const handleBodySelect = (
    e: React.SyntheticEvent<HTMLTextAreaElement, Event>
  ) => {
    const el = e.currentTarget;
    const snippet = el.value.slice(el.selectionStart, el.selectionEnd).trim();
    setSelectedSnippet(snippet);
  };

  const handleAIRewrite = async (
    action:
      | "more_natural"
      | "shorten"
      | "gift_angle"
      | "regenerate_titles"
      | "fix_compliance"
  ) => {
    if (!value.body.trim() && !value.title.trim()) {
      onNotify("请先输入或生成草稿内容后再执行 AI 润色");
      return;
    }
    setRewritingAction(action);
    try {
      const res = await apiRequest<{
        titles?: string[];
        rewrittenText: string;
        nextBody: string;
      }>("/api/drafts/rewrite", {
        method: "POST",
        body: JSON.stringify({
          draftTitle: value.title,
          draftBody: value.body,
          selectedText:
            action === "regenerate_titles" || action === "fix_compliance"
              ? undefined
              : selectedSnippet || undefined,
          action,
        }),
      });

      if (action === "regenerate_titles" && res.titles?.length) {
        onChange({
          ...value,
          title: res.titles[0],
          altTitles: res.titles.slice(1),
        });
        onNotify("已为您重新生成 4 个备选标题");
      } else {
        onChange({
          ...value,
          body: res.nextBody || value.body,
          ...(res.titles?.length ? { altTitles: res.titles } : {}),
        });
        setSelectedSnippet("");
        onNotify(
          selectedSnippet
            ? "已完成选中片段的 AI 局部改写"
            : "已完成全文 AI 润色优化"
        );
      }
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
    const suffix = compliance.captiveBredSuggestion;
    const nextBody = value.body.trim()
      ? `${value.body.trim()}\n\n🦋 ${suffix.replace(/^[（(]|[)）]$/g, "")}`
      : `🦋 ${suffix.replace(/^[（(]|[)）]$/g, "")}`;
    onChange({ ...value, body: nextBody });
    onNotify("已补入人工繁育合规说明");
  };

  const handleAddTag = () => {
    const cleaned = newTagText.replace(/^#+/, "").trim();
    if (!cleaned) return;
    if (!value.tags.includes(cleaned)) {
      onChange({ ...value, tags: [...value.tags, cleaned] });
    }
    setNewTagText("");
  };

  const handleRemoveTag = (tag: string) => {
    onChange({ ...value, tags: value.tags.filter((t) => t !== tag) });
  };

  const handleCopyAll = async () => {
    const formatted = formatXiaohongshuClipboard({
      title: value.title,
      body: value.body,
      tags: value.tags,
    });
    if (!formatted) {
      onNotify("当前还没有可复制的文案内容");
      return;
    }
    await navigator.clipboard.writeText(formatted);
    setCopied(true);
    onNotify("已复制标准小红书排版全文（标题 + 分段正文 + #标签）");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="wb-card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {/* Top Mode Switcher & Status */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.75rem",
          flexWrap: "wrap",
          paddingBlockEnd: "0.75rem",
          borderBlockEnd: "1px solid var(--border-hairline)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <button
            type="button"
            className={`wb-btn wb-btn-sm ${viewMode === "edit" ? "wb-btn-soft" : "wb-btn-ghost"}`}
            onClick={() => setViewMode("edit")}
          >
            <Edit3 size={14} />
            在线精修
          </button>
          <button
            type="button"
            className={`wb-btn wb-btn-sm ${viewMode === "preview" ? "wb-btn-soft" : "wb-btn-ghost"}`}
            onClick={() => setViewMode("preview")}
          >
            <Smartphone size={14} />
            小红书手机预览
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          {compliance.isClean ? (
            <span className="wb-pill wb-pill-forest">
              <CheckCircle2 size={13} />
              合规通过 · 已含人工繁育说明
            </span>
          ) : (
            <span className="wb-pill wb-pill-amber">
              <AlertTriangle size={13} />
              {compliance.findings.length > 0
                ? `发现 ${compliance.findings.length} 处敏感表述`
                : "建议补充人工繁育说明"}
            </span>
          )}
        </div>
      </div>

      {referenceAnalysis ? (
        <div className="wb-formula-bar">
          <strong>原帖爆款结构拆解：</strong>
          {referenceAnalysis}
        </div>
      ) : null}

      {viewMode === "preview" ? (
        <div style={{ paddingBlock: "0.5rem" }}>
          {photos && photos.length > 0 && onSelectPreviewImage ? (
            <div style={{ marginBlockEnd: "0.85rem" }}>
              <div className="wb-hint" style={{ marginBlockEnd: "0.4rem", textAlign: "center" }}>
                点击切换您上传/调整好的实拍配图作为预览封面：
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.45rem",
                  justifyContent: "center",
                  flexWrap: "wrap",
                }}
              >
                {photos.slice(0, 6).map((ph) => (
                  <button
                    key={ph.id}
                    type="button"
                    className={`wb-btn wb-btn-sm ${
                      previewImage === ph.currentUrl ? "wb-btn-soft" : ""
                    }`}
                    style={{ padding: "0.2rem 0.5rem", minHeight: "30px" }}
                    onClick={() => onSelectPreviewImage(ph.currentUrl)}
                  >
                    <img
                      src={ph.currentUrl}
                      alt={ph.title}
                      style={{
                        width: "20px",
                        height: "20px",
                        objectFit: "cover",
                        borderRadius: "4px",
                      }}
                    />
                    <span style={{ maxWidth: "100px", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {ph.title}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="wb-phone-preview">
            <div className="wb-phone-cover">
              <img
                src={previewImage || "/images/sample-xhs-card.jpg"}
                alt="小红书封面预览"
              />
            </div>
            <div className="wb-phone-body">
              <div className="wb-phone-title">
                {value.title || "（尚未填写小红书标题）"}
              </div>
              <div className="wb-phone-text">
                {value.body || "（尚未填写正文内容）"}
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
          {/* Alternative title chips */}
          {allTitleCandidates.length > 1 ? (
            <div>
              <div className="wb-label" style={{ marginBlockEnd: "0.4rem" }}>
                <span>AI 多角度备选标题（点击即可切换为主标题）</span>
              </div>
              <div className="wb-title-options">
                {allTitleCandidates.map((candidate, idx) => (
                  <button
                    key={`${idx}-${candidate}`}
                    type="button"
                    className="wb-title-chip"
                    data-active={candidate === value.title ? "true" : "false"}
                    onClick={() => handleSelectTitle(candidate)}
                  >
                    <span>{candidate}</span>
                    <span className="wb-hint">{candidate.length}字</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Main editable title */}
          <div className="wb-field" style={{ marginBlockEnd: "0.25rem" }}>
            <label htmlFor={titleInputId} className="wb-label">
              <span>主标题（小红书封面黄金字数 ≤ 20 字）</span>
              <span
                className="wb-hint"
                style={{
                  color:
                    value.title.length > 20
                      ? "var(--accent-amber)"
                      : "var(--ink-muted)",
                }}
              >
                {value.title.length} / 20 字
              </span>
            </label>
            <input
              id={titleInputId}
              name="postTitle"
              type="text"
              className="wb-input"
              value={value.title}
              onChange={(e) => onChange({ ...value, title: e.target.value })}
              placeholder="输入吸引点击的蝴蝶标本种草标题..."
            />
          </div>

          {/* AI Partial / Full Polish Toolbar */}
          <div
            className="wb-card-subtle"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.5rem",
              flexWrap: "wrap",
              padding: "0.55rem 0.75rem",
            }}
          >
            <span className="wb-hint" style={{ fontWeight: 500 }}>
              {selectedSnippet
                ? `已选中 ${selectedSnippet.length} 字片段，可局部改写：`
                : "AI 在线润色："}
            </span>
            <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="wb-btn wb-btn-sm"
                disabled={Boolean(rewritingAction)}
                onClick={() => handleAIRewrite("more_natural")}
              >
                <Sparkles size={13} />
                {rewritingAction === "more_natural" ? "润色中..." : "更自然种草"}
              </button>
              <button
                type="button"
                className="wb-btn wb-btn-sm"
                disabled={Boolean(rewritingAction)}
                onClick={() => handleAIRewrite("shorten")}
              >
                {rewritingAction === "shorten" ? "精简中..." : "精简篇幅"}
              </button>
              <button
                type="button"
                className="wb-btn wb-btn-sm"
                disabled={Boolean(rewritingAction)}
                onClick={() => handleAIRewrite("gift_angle")}
              >
                {rewritingAction === "gift_angle" ? "改写中..." : "强化送礼冲动"}
              </button>
              <button
                type="button"
                className="wb-btn wb-btn-sm"
                disabled={Boolean(rewritingAction)}
                onClick={() => handleAIRewrite("regenerate_titles")}
              >
                <RefreshCw size={13} />
                {rewritingAction === "regenerate_titles" ? "生成中..." : "换一批标题"}
              </button>
            </div>
          </div>

          {/* Body Textarea */}
          <div className="wb-field" style={{ marginBlockEnd: "0.25rem" }}>
            <label htmlFor={bodyInputId} className="wb-label">
              <span>种草正文（支持鼠标划选任意句子做 AI 局部改写）</span>
              <span className="wb-hint">{value.body.length} 字</span>
            </label>
            <textarea
              id={bodyInputId}
              name="postBody"
              rows={10}
              className="wb-textarea"
              value={value.body}
              onChange={(e) => onChange({ ...value, body: e.target.value })}
              onSelect={handleBodySelect}
              placeholder="在这里编辑小红书正文，分段留白更易读..."
            />
          </div>

          {/* Compliance Warnings & Quick Fix */}
          {!compliance.isClean ? (
            <div
              className="wb-card-subtle"
              style={{
                backgroundColor:
                  compliance.findings.length > 0
                    ? "var(--danger-soft)"
                    : "var(--accent-amber-soft)",
                borderColor:
                  compliance.findings.length > 0 ? "#efc4c2" : "#edd5b8",
                display: "flex",
                flexDirection: "column",
                gap: "0.45rem",
              }}
            >
              {compliance.findings.map((f) => (
                <div
                  key={`${f.category}-${f.matchedText}`}
                  style={{ fontSize: "0.8125rem", color: "var(--ink-primary)" }}
                >
                  <strong style={{ color: "var(--danger-coral)" }}>
                    敏感词「{f.matchedText}」：
                  </strong>
                  {f.reason}（{f.suggestion}）
                </div>
              ))}
              {!compliance.hasCaptiveBredNote && value.body.trim() ? (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.5rem",
                    flexWrap: "wrap",
                    fontSize: "0.8125rem",
                  }}
                >
                  <span>
                    提示：蝴蝶标本类目建议在文末标明“正规人工繁育非保护物种”，避免平台误判审核。
                  </span>
                  <button
                    type="button"
                    className="wb-btn wb-btn-sm"
                    onClick={handleAppendCaptiveBredNote}
                  >
                    <ShieldCheck size={13} />
                    一键补入合规说明
                  </button>
                </div>
              ) : null}
              {compliance.findings.length > 0 ? (
                <div>
                  <button
                    type="button"
                    className="wb-btn wb-btn-sm"
                    disabled={Boolean(rewritingAction)}
                    onClick={() => handleAIRewrite("fix_compliance")}
                  >
                    <ShieldCheck size={13} />
                    {rewritingAction === "fix_compliance"
                      ? "合规清理中..."
                      : "让 AI 自动替换违禁词"}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Hashtags */}
          <div className="wb-field" style={{ marginBlockEnd: "0.25rem" }}>
            <label htmlFor={tagInputId} className="wb-label">
              <span>话题标签（#）</span>
            </label>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "0.4rem",
                marginBlockEnd: "0.45rem",
              }}
            >
              {value.tags.map((tag) => (
                <span key={tag} className="wb-pill wb-pill-forest">
                  #{tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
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
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
            <div style={{ display: "flex", gap: "0.45rem" }}>
              <input
                id={tagInputId}
                name="newTag"
                type="text"
                className="wb-input"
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
                placeholder="输入新话题标签回车添加（如：蝴蝶标本）"
              />
              <button
                type="button"
                className="wb-btn wb-btn-sm"
                onClick={handleAddTag}
              >
                <Plus size={14} />
                添加
              </button>
            </div>
          </div>

          {/* Cover Suggestion */}
          <div className="wb-field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor={coverInputId} className="wb-label">
              <span>封面实拍 / 配图构图建议</span>
            </label>
            <input
              id={coverInputId}
              name="coverSuggestion"
              type="text"
              className="wb-input"
              value={value.coverSuggestion || ""}
              onChange={(e) =>
                onChange({ ...value, coverSuggestion: e.target.value })
              }
              placeholder="例如：窗边侧逆光45度斜拍胡桃木框与蝶翼金属折射..."
            />
          </div>
        </>
      )}

      {/* Action Footer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: "0.65rem",
          paddingBlockStart: "0.75rem",
          borderBlockStart: "1px solid var(--border-hairline)",
          flexWrap: "wrap",
        }}
      >
        <button type="button" className="wb-btn" onClick={handleCopyAll}>
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "已复制全文" : "一键复制小红书全文"}
        </button>
        {onSaveDraft ? (
          <button
            type="button"
            className="wb-btn wb-btn-primary"
            disabled={saving}
            onClick={onSaveDraft}
          >
            <Save size={15} />
            {saving ? "保存中..." : saveLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
