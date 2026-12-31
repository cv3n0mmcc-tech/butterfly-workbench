"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Plus, Search, Trash2 } from "lucide-react";
import { type ComposeFinishedPostSeed } from "./ComposeFinishedPostDialog";
import { type EditablePostValue, PostEditor } from "./PostEditor";
import { apiRequest } from "@/lib/ui-helpers";
import type { DraftPost, DraftStatus, PostPhoto } from "@/lib/types";

interface DraftLibraryProps {
  drafts: DraftPost[];
  photos: PostPhoto[];
  hasActiveApiKey: boolean;
  focusedDraftId: number | null;
  onDraftsChanged: (next: DraftPost[]) => void;
  onComposeFinishedPost: (seed: ComposeFinishedPostSeed) => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

const SOURCE_LABELS: Record<DraftPost["sourceModule"], string> = {
  screenshot: "截图仿写",
  hotspot: "卖货日报",
  chat: "灵感共创",
  manual: "手动创建",
};

const STATUS_LABELS: Record<DraftStatus, string> = {
  draft: "草稿打磨",
  ready: "定稿待发",
  published: "已发布",
};

export function DraftLibrary({
  drafts,
  photos,
  hasActiveApiKey,
  focusedDraftId,
  onDraftsChanged,
  onComposeFinishedPost,
  onMissingApiKey,
  onNotify,
}: DraftLibraryProps) {
  const [selectedId, setSelectedId] = useState<number | null>(
    focusedDraftId || drafts[0]?.id || null
  );
  const [statusFilter, setStatusFilter] = useState<"all" | DraftStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [saving, setSaving] = useState(false);

  const [editorValue, setEditorValue] = useState<EditablePostValue>({
    title: "",
    altTitles: [],
    body: "",
    tags: [],
    coverSuggestion: "",
  });
  const [editorStatus, setEditorStatus] = useState<DraftStatus>("draft");
  const [editorCover, setEditorCover] = useState<string>("");

  useEffect(() => {
    if (focusedDraftId) {
      setSelectedId(focusedDraftId);
    } else if (!selectedId && drafts[0]) {
      setSelectedId(drafts[0].id);
    }
  }, [focusedDraftId, drafts, selectedId]);

  const activeDraft = useMemo(
    () => drafts.find((d) => d.id === selectedId) || null,
    [drafts, selectedId]
  );

  const loadedDraftKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeDraft) {
      loadedDraftKeyRef.current = null;
      return;
    }
    const key = `${activeDraft.id}:${activeDraft.updatedAt}`;
    if (loadedDraftKeyRef.current === key) return;
    loadedDraftKeyRef.current = key;
    setEditorValue({
      title: activeDraft.selectedTitle,
      altTitles: activeDraft.alternativeTitles,
      body: activeDraft.body,
      tags: activeDraft.tags,
      coverSuggestion: activeDraft.coverSuggestion,
    });
    setEditorStatus(activeDraft.status);
    setEditorCover(activeDraft.referenceImages[0] || photos[0]?.currentUrl || "");
  }, [activeDraft, photos]);

  const filteredDrafts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drafts.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.selectedTitle.toLowerCase().includes(q) ||
        d.body.toLowerCase().includes(q)
      );
    });
  }, [drafts, statusFilter, searchQuery]);

  const handleNewBlankDraft = async () => {
    try {
      const created = await apiRequest<DraftPost>("/api/drafts", {
        method: "POST",
        body: JSON.stringify({
          sourceModule: "manual",
          selectedTitle: "新建蝴蝶标本种草笔记🦋",
          alternativeTitles: [],
          body: "写下您的种草正文...\n\n🦋 标本源自正规人工繁育农场，非国家重点保护野生动物，安心欣赏自然之美。",
          tags: ["蝴蝶标本", "家居美学"],
          referenceImages: photos[0] ? [photos[0].currentUrl] : [],
          status: "draft",
        }),
      });
      onDraftsChanged([created, ...drafts]);
      setSelectedId(created.id);
      onNotify("已新建空白草稿");
    } catch (err) {
      onNotify((err as Error).message || "新建草稿失败");
    }
  };

  const handleSaveCurrent = async () => {
    if (!activeDraft) return;
    setSaving(true);
    try {
      const nextImages = editorCover
        ? [
            editorCover,
            ...activeDraft.referenceImages.filter((u) => u !== editorCover),
          ]
        : activeDraft.referenceImages;
      const updated = await apiRequest<DraftPost>(
        `/api/drafts/${activeDraft.id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            selectedTitle: editorValue.title,
            alternativeTitles: editorValue.altTitles,
            body: editorValue.body,
            tags: editorValue.tags,
            coverSuggestion: editorValue.coverSuggestion || "",
            referenceImages: nextImages,
            status: editorStatus,
          }),
        }
      );
      onDraftsChanged(
        drafts.map((d) => (d.id === updated.id ? updated : d))
      );
      onNotify("草稿修改已保存");
    } catch (err) {
      onNotify((err as Error).message || "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (nextStatus: DraftStatus) => {
    setEditorStatus(nextStatus);
    if (!activeDraft) return;
    try {
      const updated = await apiRequest<DraftPost>(
        `/api/drafts/${activeDraft.id}`,
        {
          method: "PUT",
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      onDraftsChanged(
        drafts.map((d) => (d.id === updated.id ? updated : d))
      );
    } catch (err) {
      onNotify((err as Error).message || "更新状态失败");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/drafts/${id}`, { method: "DELETE" });
      const remaining = drafts.filter((d) => d.id !== id);
      onDraftsChanged(remaining);
      if (selectedId === id) {
        setSelectedId(remaining[0]?.id ?? null);
      }
      onNotify("草稿已删除");
    } catch (err) {
      onNotify((err as Error).message || "删除草稿失败");
    }
  };

  return (
    <div className="wb-split-studio">
      {/* Left List */}
      <section
        className="wb-card"
        aria-label="草稿内容列表"
        style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ fontSize: "0.96rem" }}>
            草稿内容库（{drafts.length} 篇）
          </strong>
          <button
            type="button"
            className="wb-btn wb-btn-primary wb-btn-sm"
            onClick={() => void handleNewBlankDraft()}
          >
            <Plus size={14} />
            新建草稿
          </button>
        </div>

        <search style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          <div style={{ position: "relative" }}>
            <label htmlFor="draft-search-input" className="visually-hidden">
              搜索草稿
            </label>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: "0.7rem",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--ink-muted)",
              }}
            />
            <input
              id="draft-search-input"
              type="search"
              className="wb-input"
              style={{ paddingInlineStart: "2rem", paddingBlock: "0.38rem" }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索草稿标题或正文..."
            />
          </div>

          <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
            {(
              [
                { key: "all", label: "全部" },
                { key: "draft", label: "草稿打磨" },
                { key: "ready", label: "定稿待发" },
                { key: "published", label: "已发布" },
              ] as const
            ).map((st) => (
              <button
                key={st.key}
                type="button"
                className={`wb-btn wb-btn-sm ${
                  statusFilter === st.key ? "wb-btn-soft" : "wb-btn-ghost"
                }`}
                onClick={() => setStatusFilter(st.key)}
              >
                {st.label}
              </button>
            ))}
          </div>
        </search>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxHeight: "600px", overflowY: "auto" }}>
          {filteredDrafts.length === 0 ? (
            <div className="wb-hint" style={{ textAlign: "center", paddingBlock: "1.5rem" }}>
              暂无匹配的草稿
            </div>
          ) : (
            filteredDrafts.map((d) => (
              <div
                key={d.id}
                className="wb-card-subtle"
                style={{
                  cursor: "pointer",
                  backgroundColor:
                    d.id === selectedId
                      ? "var(--accent-forest-soft)"
                      : "var(--bg-surface)",
                  borderColor:
                    d.id === selectedId
                      ? "var(--accent-forest)"
                      : "var(--border-hairline)",
                }}
                onClick={() => setSelectedId(d.id)}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBlockEnd: "0.25rem",
                  }}
                >
                  <div style={{ display: "flex", gap: "0.35rem" }}>
                    <span className="wb-pill">{SOURCE_LABELS[d.sourceModule]}</span>
                    <span
                      className={`wb-pill ${
                        d.status === "ready"
                          ? "wb-pill-forest"
                          : d.status === "published"
                          ? "wb-pill-amber"
                          : ""
                      }`}
                    >
                      {STATUS_LABELS[d.status]}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="wb-btn wb-btn-ghost wb-btn-sm"
                    style={{ padding: "0.15rem", minHeight: "22px" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDelete(d.id);
                    }}
                    aria-label="删除草稿"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div style={{ fontWeight: 600, fontSize: "0.88rem", marginBlockEnd: "0.2rem" }}>
                  {d.selectedTitle}
                </div>
                <div
                  className="wb-hint"
                  style={{
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {d.body}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Right Editor */}
      <section aria-label="草稿精修区">
        {activeDraft ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <div
              className="wb-card-subtle"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "0.5rem",
              }}
            >
              <span style={{ fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                来源：{SOURCE_LABELS[activeDraft.sourceModule]} · 创建于 {activeDraft.createdAt}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <span className="wb-hint">稿件状态：</span>
                {(["draft", "ready", "published"] as DraftStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`wb-btn wb-btn-sm ${
                      editorStatus === st ? "wb-btn-soft" : "wb-btn-ghost"
                    }`}
                    onClick={() => void handleStatusChange(st)}
                  >
                    {STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>

            <PostEditor
              value={editorValue}
              onChange={setEditorValue}
              hasActiveApiKey={hasActiveApiKey}
              previewImage={editorCover}
              photos={photos}
              onSelectPreviewImage={setEditorCover}
              referenceAnalysis={activeDraft.referenceAnalysis}
              onSaveDraft={handleSaveCurrent}
              onComposeFinishedPost={() =>
                onComposeFinishedPost({
                  sourceModule: "draft",
                  sourceDraftId: activeDraft.id,
                  title: editorValue.title,
                  body: editorValue.body,
                  tags: editorValue.tags,
                  preselectedUrls: editorCover ? [editorCover] : [],
                })
              }
              saveLabel="保存修改"
              saving={saving}
              onMissingApiKey={onMissingApiKey}
              onNotify={onNotify}
            />
          </div>
        ) : (
          <div className="wb-card" style={{ textAlign: "center", paddingBlock: "3rem" }}>
            <FileText
              size={32}
              style={{ color: "var(--ink-muted)", marginBlockEnd: "0.5rem" }}
            />
            <p className="wb-hint">请从左侧选择一篇草稿或点击「新建草稿」</p>
          </div>
        )}
      </section>
    </div>
  );
}
