"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  ImagePlus,
  Layers,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { FinishedPostCarousel } from "./FinishedPostCarousel";
import { type EditablePostValue, PostEditor } from "./PostEditor";
import { scanCompliance } from "@/lib/compliance";
import { apiRequest, formatXiaohongshuClipboard } from "@/lib/ui-helpers";
import type {
  FinishedPost,
  FinishedPostImage,
  FinishedPostSource,
  FinishedPostStatus,
  PostPhoto,
} from "@/lib/types";

interface FinishedPostsLibraryProps {
  finishedPosts: FinishedPost[];
  photos: PostPhoto[];
  hasActiveApiKey: boolean;
  focusedFinishedPostId: number | null;
  onClearFocusedFinishedPost: () => void;
  onFinishedPostsChanged: (next: FinishedPost[]) => void;
  onPhotosChanged: (next: PostPhoto[]) => void;
  onRequestCompose: () => void;
  onOpenPhotoStudio: () => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

const SOURCE_LABELS: Record<FinishedPostSource, string> = {
  screenshot: "截图仿写",
  photos: "帖子配图",
  hotspot: "卖货日报",
  chat: "灵感共创",
  draft: "草稿库",
  manual: "手动合成",
};

const PUBLISH_STATUS_LABELS: Record<FinishedPostStatus, string> = {
  ready: "待发布",
  published: "已发布",
};

function photoToFinishedImage(photo: PostPhoto): FinishedPostImage {
  return {
    url: photo.currentUrl,
    photoId: photo.id,
    label: photo.title,
    isEdited: photo.currentUrl !== photo.originalUrl || photo.edits.length > 0,
  };
}

export function FinishedPostsLibrary({
  finishedPosts,
  photos,
  hasActiveApiKey,
  focusedFinishedPostId,
  onClearFocusedFinishedPost,
  onFinishedPostsChanged,
  onPhotosChanged,
  onRequestCompose,
  onOpenPhotoStudio,
  onMissingApiKey,
  onNotify,
}: FinishedPostsLibraryProps) {
  const [selectedId, setSelectedId] = useState<number | null>(
    focusedFinishedPostId
  );
  const [statusFilter, setStatusFilter] = useState<"all" | FinishedPostStatus>(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [editPost, setEditPost] = useState<EditablePostValue>({
    title: "",
    altTitles: [],
    body: "",
    tags: [],
    coverSuggestion: "",
  });
  const [editImages, setEditImages] = useState<FinishedPostImage[]>([]);
  const loadedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (focusedFinishedPostId) {
      setSelectedId(focusedFinishedPostId);
      setIsEditing(false);
      onClearFocusedFinishedPost();
    }
  }, [focusedFinishedPostId, onClearFocusedFinishedPost]);

  const activePost = useMemo(
    () => finishedPosts.find((p) => p.id === selectedId) || null,
    [finishedPosts, selectedId]
  );

  useEffect(() => {
    if (!activePost) {
      loadedKeyRef.current = null;
      return;
    }
    const key = `${activePost.id}:${activePost.updatedAt}`;
    if (loadedKeyRef.current === key) return;
    loadedKeyRef.current = key;
    setEditPost({
      title: activePost.title,
      altTitles: [],
      body: activePost.body,
      tags: activePost.tags,
      coverSuggestion: "",
    });
    setEditImages(activePost.images);
  }, [activePost]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return finishedPosts.filter((p) => {
      if (statusFilter !== "all" && p.publishStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [finishedPosts, statusFilter, searchQuery]);

  const readyCount = finishedPosts.filter(
    (p) => p.publishStatus === "ready"
  ).length;
  const publishedCount = finishedPosts.filter(
    (p) => p.publishStatus === "published"
  ).length;

  const handleCopyPost = async (post: FinishedPost) => {
    const formatted = formatXiaohongshuClipboard({
      title: post.title,
      body: post.body,
      tags: post.tags,
    });
    if (!formatted) {
      onNotify("暂无可复制内容");
      return;
    }
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedId(post.id);
      onNotify("已复制小红书排版全文");
      setTimeout(() => {
        setCopiedId((cur) => (cur === post.id ? null : cur));
      }, 2000);
    } catch {
      onNotify("复制失败，请手动全选复制");
    }
  };

  const handleStatusChange = async (
    post: FinishedPost,
    nextStatus: FinishedPostStatus
  ) => {
    if (post.publishStatus === nextStatus) return;
    try {
      const updated = await apiRequest<FinishedPost>(
        `/api/finished-posts/${post.id}`,
        {
          method: "PUT",
          body: JSON.stringify({ publishStatus: nextStatus }),
        }
      );
      onFinishedPostsChanged(
        finishedPosts.map((p) => (p.id === updated.id ? updated : p))
      );
      onNotify(`已标记为「${PUBLISH_STATUS_LABELS[nextStatus]}」`);
    } catch (err) {
      onNotify((err as Error).message || "更新发布状态失败");
    }
  };

  const handleSaveEdits = async () => {
    if (!activePost) return;
    setSaving(true);
    try {
      const updated = await apiRequest<FinishedPost>(
        `/api/finished-posts/${activePost.id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            title: editPost.title.trim() || "未命名小红书成品文案",
            body: editPost.body,
            tags: editPost.tags,
            images: editImages,
          }),
        }
      );
      onFinishedPostsChanged(
        finishedPosts.map((p) => (p.id === updated.id ? updated : p))
      );
      setIsEditing(false);
      onNotify("成品文案与配图已更新");
    } catch (err) {
      onNotify((err as Error).message || "保存成品文案失败");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/finished-posts/${id}`, { method: "DELETE" });
      const remaining = finishedPosts.filter((p) => p.id !== id);
      onFinishedPostsChanged(remaining);
      if (selectedId === id) {
        setSelectedId(null);
        setIsEditing(false);
      }
      onNotify("已删除该篇成品文案");
    } catch (err) {
      onNotify((err as Error).message || "删除失败");
    }
  };

  const toggleEditPhoto = (photo: PostPhoto) => {
    const exists = editImages.some(
      (img) => img.photoId === photo.id || img.url === photo.currentUrl
    );
    if (exists) {
      setEditImages((prev) =>
        prev.filter(
          (img) => img.photoId !== photo.id && img.url !== photo.currentUrl
        )
      );
      return;
    }
    if (editImages.length >= 9) {
      onNotify("每篇成品文案最多包含 9 张配图");
      return;
    }
    setEditImages((prev) => [...prev, photoToFinishedImage(photo)]);
  };

  const moveEditImage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= editImages.length) return;
    setEditImages((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const setEditCover = (idx: number) => {
    if (idx <= 0 || idx >= editImages.length) return;
    setEditImages((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.unshift(item);
      return next;
    });
  };

  const handleUploadInEdit = async (files: File[]) => {
    const valid = files.filter((f) => f.type.startsWith("image/"));
    if (valid.length === 0) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      valid.slice(0, 8).forEach((f) => fd.append("files", f));
      const res = await apiRequest<{
        created: PostPhoto[];
        photos: PostPhoto[];
      }>("/api/photos", {
        method: "POST",
        body: fd,
      });
      onPhotosChanged(res.photos);
      setEditImages((prev) => {
        const seen = new Set(prev.map((x) => x.url));
        const additions = res.created
          .map(photoToFinishedImage)
          .filter((x) => !seen.has(x.url));
        return [...prev, ...additions].slice(0, 9);
      });
      onNotify(`已上传并添加 ${res.created.length} 张配图`);
    } catch (err) {
      onNotify((err as Error).message || "上传配图失败");
    } finally {
      setUploadingPhoto(false);
    }
  };

  // ==================== DETAIL / EDIT VIEW ====================
  if (activePost) {
    const compliance = scanCompliance(`${activePost.title}\n${activePost.body}`);

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "1.15rem" }}>
        {/* Clean Single-Row Detail Toolbar */}
        <div className="wb-finished-toolbar">
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="wb-btn wb-btn-ghost wb-btn-sm"
              onClick={() => {
                setSelectedId(null);
                setIsEditing(false);
              }}
            >
              <ArrowLeft size={14} />
              返回成品文案列表
            </button>
            <span className="wb-pill">{SOURCE_LABELS[activePost.sourceModule]}</span>
            <span className="wb-hint" style={{ fontSize: "0.76rem" }}>
              {activePost.images.length} 张配图 · 更新于 {activePost.updatedAt}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <div className="wb-segmented" role="group" aria-label="发布状态">
              <button
                type="button"
                aria-pressed={activePost.publishStatus === "ready"}
                onClick={() => void handleStatusChange(activePost, "ready")}
              >
                待发布
              </button>
              <button
                type="button"
                aria-pressed={activePost.publishStatus === "published"}
                onClick={() => void handleStatusChange(activePost, "published")}
              >
                已发布
              </button>
            </div>

            <button
              type="button"
              className={`wb-btn wb-btn-sm ${
                isEditing ? "wb-btn-soft" : "wb-btn-ghost"
              }`}
              onClick={() => {
                if (isEditing) {
                  setEditPost({
                    title: activePost.title,
                    altTitles: [],
                    body: activePost.body,
                    tags: activePost.tags,
                    coverSuggestion: "",
                  });
                  setEditImages(activePost.images);
                  setIsEditing(false);
                } else {
                  setIsEditing(true);
                }
              }}
            >
              {isEditing ? <Eye size={14} /> : <Edit3 size={14} />}
              {isEditing ? "取消编辑" : "编辑图文"}
            </button>

            <button
              type="button"
              className="wb-btn wb-btn-danger wb-btn-sm"
              onClick={() => void handleDelete(activePost.id)}
            >
              <Trash2 size={13} />
              删除
            </button>
          </div>
        </div>

        {/* Focused Two-Column Xiaohongshu Post Sheet */}
        <div className="wb-finished-detail-grid">
          {/* Left: Multi-Image Carousel + Photo Management */}
          <aside className="wb-rail-sticky" aria-label="成品配图画廊">
            <div className="wb-card" style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <FinishedPostCarousel
                images={isEditing ? editImages : activePost.images}
                title={isEditing ? editPost.title : activePost.title}
                showDownload={!isEditing}
              />

              {isEditing ? (
                <>
                  {/* Reorder / Remove Selected Images */}
                  {editImages.length > 0 ? (
                    <div>
                      <div className="wb-hint" style={{ marginBlockEnd: "0.35rem" }}>
                        配图顺序（第 1 张为封面）：
                      </div>
                      <div className="wb-selected-strip">
                        {editImages.map((img, idx) => (
                          <div key={`${img.url}-${idx}`} className="wb-selected-chip">
                            <img src={img.url} alt={img.label || `图 ${idx + 1}`} />
                            <div className="wb-selected-chip-meta">
                              <span style={{ fontWeight: 600, fontSize: "0.72rem" }}>
                                {idx === 0 ? "封面" : `图 ${idx + 1}`}
                              </span>
                              <div className="wb-selected-chip-actions">
                                {idx > 0 ? (
                                  <button
                                    type="button"
                                    className="wb-icon-mini"
                                    title="设为封面"
                                    aria-label="设为封面"
                                    onClick={() => setEditCover(idx)}
                                  >
                                    <Star size={11} />
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="wb-icon-mini"
                                  aria-label="左移"
                                  disabled={idx === 0}
                                  onClick={() => moveEditImage(idx, -1)}
                                >
                                  <ArrowLeft size={11} />
                                </button>
                                <button
                                  type="button"
                                  className="wb-icon-mini"
                                  aria-label="右移"
                                  disabled={idx === editImages.length - 1}
                                  onClick={() => moveEditImage(idx, 1)}
                                >
                                  <ArrowRight size={11} />
                                </button>
                                <button
                                  type="button"
                                  className="wb-icon-mini"
                                  aria-label="移除"
                                  onClick={() =>
                                    setEditImages((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
                                  }
                                >
                                  <X size={11} />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Add / Toggle Adjusted Photos from PhotoStudio */}
                  <div
                    style={{
                      borderBlockStart: "1px solid var(--border-hairline)",
                      paddingBlockStart: "0.75rem",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "0.4rem",
                        marginBlockEnd: "0.5rem",
                      }}
                    >
                      <span className="wb-section-kicker">从「帖子配图」勾选</span>
                      <button
                        type="button"
                        className="wb-btn wb-btn-ghost wb-btn-sm"
                        disabled={uploadingPhoto}
                        onClick={() => uploadInputRef.current?.click()}
                      >
                        <ImagePlus size={13} />
                        {uploadingPhoto ? "上传中..." : "上传新图"}
                      </button>
                      <input
                        ref={uploadInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        className="visually-hidden"
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length > 0) void handleUploadInEdit(files);
                          e.target.value = "";
                        }}
                      />
                    </div>
                    {photos.length === 0 ? (
                      <p className="wb-hint">暂无已上传的帖子配图。</p>
                    ) : (
                      <div className="wb-photo-choice-grid" style={{ maxHeight: "200px" }}>
                        {photos.map((photo) => {
                          const pickedIdx = editImages.findIndex(
                            (img) =>
                              img.photoId === photo.id ||
                              img.url === photo.currentUrl
                          );
                          const isSelected = pickedIdx >= 0;
                          const isEdited =
                            photo.currentUrl !== photo.originalUrl ||
                            photo.edits.length > 0;
                          return (
                            <label key={photo.id} className="wb-photo-choice-card">
                              <input
                                type="checkbox"
                                className="visually-hidden"
                                checked={isSelected}
                                onChange={() => toggleEditPhoto(photo)}
                              />
                              <img src={photo.currentUrl} alt={photo.title} />
                              <span className="wb-photo-choice-check" aria-hidden="true">
                                {isSelected
                                  ? pickedIdx === 0
                                    ? "封面"
                                    : `#${pickedIdx + 1}`
                                  : <Check size={11} />}
                              </span>
                              {isEdited ? (
                                <span className="wb-photo-choice-edited">
                                  <Sparkles size={10} />
                                  AI
                                </span>
                              ) : null}
                              <span className="wb-photo-choice-title">
                                {photo.title}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : activePost.images.length > 1 ? (
                <div className="wb-version-strip" aria-label="全部配图缩略图">
                  {activePost.images.map((img, idx) => (
                    <a
                      key={`thumb-${img.url}-${idx}`}
                      href={img.url}
                      download={`${activePost.title || "配图"}-图${idx + 1}.png`}
                      className="wb-version-card"
                      style={{ textDecoration: "none", flex: "0 0 68px" }}
                      title={`点击下载第 ${idx + 1} 张配图`}
                    >
                      <img src={img.url} alt={img.label || `图 ${idx + 1}`} />
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.18rem" }}>
                        <Download size={10} />
                        {idx === 0 ? "封面" : `图${idx + 1}`}
                      </span>
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          </aside>

          {/* Right: Complete Xiaohongshu Copy Reading Sheet or Inline Editor */}
          <section aria-label="成品小红书正文">
            {isEditing ? (
              <PostEditor
                value={editPost}
                onChange={setEditPost}
                hasActiveApiKey={hasActiveApiKey}
                previewImage={editImages[0]?.url}
                onSaveDraft={handleSaveEdits}
                saveLabel="保存成品修改"
                saving={saving}
                onMissingApiKey={onMissingApiKey}
                onNotify={onNotify}
              />
            ) : (
              <article
                className="wb-card"
                style={{ display: "flex", flexDirection: "column", gap: "1.15rem" }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.6rem",
                    flexWrap: "wrap",
                    paddingBlockEnd: "0.85rem",
                    borderBlockEnd: "1px solid var(--border-hairline)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <span
                      className={`wb-pill ${
                        activePost.publishStatus === "published"
                          ? "wb-pill-amber"
                          : "wb-pill-forest"
                      }`}
                    >
                      {PUBLISH_STATUS_LABELS[activePost.publishStatus]}
                    </span>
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

                  <span className="wb-hint">
                    标题 {activePost.title.length}/20 字 · 正文 {activePost.body.length} 字
                  </span>
                </div>

                <h3
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontSize: "1.35rem",
                    fontWeight: 600,
                    lineHeight: 1.45,
                    letterSpacing: "-0.01em",
                  }}
                >
                  {activePost.title}
                </h3>

                <div
                  style={{
                    fontSize: "0.94rem",
                    lineHeight: 1.85,
                    color: "var(--ink-primary)",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {activePost.body || "（暂未填写正文）"}
                </div>

                {activePost.tags.length > 0 ? (
                  <div className="wb-chip-row">
                    {activePost.tags.map((tag) => (
                      <span key={tag} className="wb-pill wb-pill-forest">
                        #{tag}
                      </span>
                    ))}
                  </div>
                ) : null}

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.65rem",
                    flexWrap: "wrap",
                    paddingBlockStart: "1rem",
                    borderBlockStart: "1px solid var(--border-hairline)",
                  }}
                >
                  <button
                    type="button"
                    className="wb-btn wb-btn-ghost wb-btn-sm"
                    onClick={() => setIsEditing(true)}
                  >
                    <Edit3 size={14} />
                    修改文案或增删配图
                  </button>

                  <button
                    type="button"
                    className="wb-btn wb-btn-primary"
                    onClick={() => void handleCopyPost(activePost)}
                  >
                    {copiedId === activePost.id ? (
                      <Check size={15} />
                    ) : (
                      <Copy size={15} />
                    )}
                    {copiedId === activePost.id ? "已复制全文" : "一键复制小红书全文"}
                  </button>
                </div>
              </article>
            )}
          </section>
        </div>
      </div>
    );
  }

  // ==================== GALLERY OVERVIEW ====================
  if (finishedPosts.length === 0) {
    return (
      <div className="wb-focus-shell">
        <section
          className="wb-card"
          aria-label="成品文案空状态"
          style={{ textAlign: "center", paddingBlock: "3.2rem", paddingInline: "2rem" }}
        >
          <BookOpenCheck
            size={32}
            style={{ color: "var(--accent-forest)", marginBlockEnd: "0.65rem" }}
          />
          <h3
            style={{
              fontFamily: "var(--font-serif)",
              fontSize: "1.15rem",
              fontWeight: 600,
              marginBlockEnd: "0.4rem",
            }}
          >
            还没有保存的小红书成品文案
          </h3>
          <p
            className="wb-hint"
            style={{ maxWidth: "460px", marginInline: "auto", lineHeight: 1.7, marginBlockEnd: "1.35rem" }}
          >
            将您在「截图仿写 / 灵感共创 / 草稿库」写好的文案，与「帖子配图」中调整好的多张实拍成图组合，即可生成完整的小红书成品文案，随时预览、复制与下载发布。
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: "0.65rem", flexWrap: "wrap" }}>
            <button
              type="button"
              id="btn-new-finished-post"
              className="wb-btn wb-btn-primary"
              onClick={onRequestCompose}
            >
              <Layers size={15} />
              合成第一篇成品文案
            </button>
            <button
              type="button"
              className="wb-btn wb-btn-ghost"
              onClick={onOpenPhotoStudio}
            >
              <Wand2 size={14} />
              先去上传并调整配图
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      {/* Clean Single-Row Filter & Compose Bar */}
      <div className="wb-finished-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
          <div className="wb-segmented" role="group" aria-label="按发布状态筛选">
            <button
              type="button"
              aria-pressed={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
            >
              全部 ({finishedPosts.length})
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === "ready"}
              onClick={() => setStatusFilter("ready")}
            >
              待发布 ({readyCount})
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === "published"}
              onClick={() => setStatusFilter("published")}
            >
              已发布 ({publishedCount})
            </button>
          </div>

          <search style={{ position: "relative", minWidth: "210px" }}>
            <label htmlFor="finished-post-search" className="visually-hidden">
              搜索成品文案
            </label>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: "0.65rem",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--ink-muted)",
              }}
            />
            <input
              id="finished-post-search"
              type="search"
              className="wb-input"
              style={{ paddingInlineStart: "1.95rem", paddingBlock: "0.34rem", fontSize: "0.82rem" }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索标题、正文或标签..."
            />
          </search>
        </div>

        <button
          type="button"
          id="btn-new-finished-post"
          className="wb-btn wb-btn-primary wb-btn-sm"
          onClick={onRequestCompose}
        >
          <Plus size={14} />
          合成成品文案
        </button>
      </div>

      {/* Xiaohongshu Editorial Card Grid */}
      {filteredPosts.length === 0 ? (
        <div className="wb-card" style={{ textAlign: "center", paddingBlock: "2.5rem" }}>
          <p className="wb-hint">没有匹配的成品文案</p>
        </div>
      ) : (
        <div className="wb-finished-grid" aria-label="小红书成品文案列表">
          {filteredPosts.map((post) => {
            const cover = post.images[0];
            return (
              <article key={post.id} className="wb-finished-card">
                <button
                  type="button"
                  className="wb-finished-card-cover-wrap"
                  aria-label={`查看成品文案：${post.title}`}
                  onClick={() => {
                    setSelectedId(post.id);
                    setIsEditing(false);
                  }}
                >
                  {cover ? (
                    <img src={cover.url} alt={post.title} loading="lazy" />
                  ) : (
                    <div
                      style={{
                        width: "100%",
                        height: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "var(--ink-muted)",
                        fontSize: "0.8rem",
                      }}
                    >
                      暂未配置配图
                    </div>
                  )}
                  <div className="wb-finished-card-badges">
                    <span
                      className="wb-carousel-badge"
                      style={{
                        backgroundColor:
                          post.publishStatus === "published"
                            ? "rgba(180, 118, 44, 0.88)"
                            : "rgba(36, 80, 66, 0.88)",
                      }}
                    >
                      {PUBLISH_STATUS_LABELS[post.publishStatus]}
                    </span>
                    <span className="wb-carousel-badge">
                      {post.images.length > 0 ? `${post.images.length} 图` : "纯文"}
                    </span>
                  </div>
                </button>

                <div className="wb-finished-card-body">
                  <button
                    type="button"
                    className="wb-finished-card-title"
                    onClick={() => {
                      setSelectedId(post.id);
                      setIsEditing(false);
                    }}
                  >
                    {post.title}
                  </button>

                  {post.body ? (
                    <p className="wb-finished-card-excerpt">{post.body}</p>
                  ) : null}

                  {post.tags.length > 0 ? (
                    <div className="wb-chip-row" style={{ gap: "0.28rem" }}>
                      {post.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="wb-hint"
                          style={{ color: "var(--accent-forest)", fontSize: "0.73rem" }}
                        >
                          #{tag}
                        </span>
                      ))}
                      {post.tags.length > 3 ? (
                        <span className="wb-hint" style={{ fontSize: "0.72rem" }}>
                          +{post.tags.length - 3}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <footer className="wb-finished-card-footer">
                    <span className="wb-hint" style={{ fontSize: "0.73rem" }}>
                      {SOURCE_LABELS[post.sourceModule]}
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                      <button
                        type="button"
                        className="wb-btn wb-btn-ghost wb-btn-sm"
                        style={{ padding: "0.2rem 0.45rem", minHeight: "26px", fontSize: "0.74rem" }}
                        onClick={() => void handleCopyPost(post)}
                      >
                        {copiedId === post.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === post.id ? "已复制" : "复制"}
                      </button>
                      <button
                        type="button"
                        className="wb-btn wb-btn-ghost wb-btn-sm"
                        style={{ padding: "0.2rem", minHeight: "26px", color: "var(--ink-muted)" }}
                        aria-label={`删除成品文案 ${post.title}`}
                        onClick={() => void handleDelete(post.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </footer>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
