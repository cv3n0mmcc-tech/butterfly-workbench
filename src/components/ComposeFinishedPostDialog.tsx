"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Layers,
  Plus,
  Sparkles,
  Star,
  Wand2,
  X,
} from "lucide-react";
import { NativeDialog } from "./NativeDialog";
import { apiRequest, shouldSubmitOnEnter } from "@/lib/ui-helpers";
import type {
  DraftPost,
  FinishedPost,
  FinishedPostImage,
  FinishedPostSource,
  FinishedPostStatus,
  PostPhoto,
} from "@/lib/types";

export interface ComposeFinishedPostSeed {
  sourceModule: FinishedPostSource;
  sourceDraftId?: number | null;
  title?: string;
  body?: string;
  tags?: string[];
  preselectedPhotoIds?: number[];
  preselectedUrls?: string[];
}

interface ComposeFinishedPostDialogProps {
  open: boolean;
  seed: ComposeFinishedPostSeed | null;
  photos: PostPhoto[];
  drafts: DraftPost[];
  onClose: () => void;
  onPhotosChanged: (next: PostPhoto[]) => void;
  onSaved: (created: FinishedPost) => void;
  onOpenPhotoStudio: () => void;
  onNotify: (msg: string) => void;
}

function photoToFinishedImage(photo: PostPhoto): FinishedPostImage {
  return {
    url: photo.currentUrl,
    photoId: photo.id,
    label: photo.title,
    isEdited: photo.currentUrl !== photo.originalUrl || photo.edits.length > 0,
  };
}

export function ComposeFinishedPostDialog({
  open,
  seed,
  photos,
  drafts,
  onClose,
  onPhotosChanged,
  onSaved,
  onOpenPhotoStudio,
  onNotify,
}: ComposeFinishedPostDialogProps) {
  const formId = useId();
  const titleId = useId();
  const bodyId = useId();
  const tagInputId = useId();
  const draftPickId = useId();
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<string[]>(["蝴蝶标本"]);
  const [newTag, setNewTag] = useState("");
  const [selectedImages, setSelectedImages] = useState<FinishedPostImage[]>([]);
  const [publishStatus, setPublishStatus] =
    useState<FinishedPostStatus>("ready");
  const [sourceModule, setSourceModule] =
    useState<FinishedPostSource>("manual");
  const [sourceDraftId, setSourceDraftId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Hydrate modal form whenever it opens with a new seed
  useEffect(() => {
    if (!open) return;
    setSourceModule(seed?.sourceModule || "manual");
    setSourceDraftId(seed?.sourceDraftId ?? null);
    setTitle(seed?.title || "");
    setBody(seed?.body || "");
    setTags(seed?.tags && seed.tags.length > 0 ? seed.tags : ["蝴蝶标本"]);
    setNewTag("");
    setPublishStatus("ready");

    // Preselect matching adjusted photos from PostPhoto library
    const picked: FinishedPostImage[] = [];
    const seenUrls = new Set<string>();

    if (seed?.preselectedPhotoIds && seed.preselectedPhotoIds.length > 0) {
      for (const pid of seed.preselectedPhotoIds) {
        const found = photos.find((p) => p.id === pid);
        if (found && !seenUrls.has(found.currentUrl)) {
          seenUrls.add(found.currentUrl);
          picked.push(photoToFinishedImage(found));
        }
      }
    }

    if (seed?.preselectedUrls && seed.preselectedUrls.length > 0) {
      for (const rawUrl of seed.preselectedUrls) {
        const matched = photos.find(
          (p) =>
            p.currentUrl === rawUrl ||
            p.originalUrl === rawUrl ||
            p.edits.some((ed) => ed.resultUrl === rawUrl)
        );
        if (matched && !seenUrls.has(matched.currentUrl)) {
          seenUrls.add(matched.currentUrl);
          picked.push(photoToFinishedImage(matched));
        }
      }
    }

    setSelectedImages(picked.slice(0, 9));
    // Only re-seed when dialog transitions to open or seed object changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, seed]);

  const togglePhoto = (photo: PostPhoto) => {
    const exists = selectedImages.some(
      (img) => img.photoId === photo.id || img.url === photo.currentUrl
    );
    if (exists) {
      setSelectedImages((prev) =>
        prev.filter(
          (img) => img.photoId !== photo.id && img.url !== photo.currentUrl
        )
      );
      return;
    }
    if (selectedImages.length >= 9) {
      onNotify("每篇成品文案最多选择 9 张配图");
      return;
    }
    setSelectedImages((prev) => [...prev, photoToFinishedImage(photo)]);
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= selectedImages.length) return;
    setSelectedImages((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const setAsCover = (index: number) => {
    if (index <= 0 || index >= selectedImages.length) return;
    setSelectedImages((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.unshift(item);
      return next;
    });
  };

  const removeImageAt = (index: number) => {
    setSelectedImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleQuickUploadPhotos = async (files: File[]) => {
    const valid = files.filter((f) => f.type.startsWith("image/"));
    if (valid.length === 0) {
      onNotify("请上传 PNG / JPG / WebP 格式图片");
      return;
    }
    setUploading(true);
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
      setSelectedImages((prev) => {
        const existing = new Set(prev.map((x) => x.url));
        const additions = res.created
          .map(photoToFinishedImage)
          .filter((x) => !existing.has(x.url));
        return [...prev, ...additions].slice(0, 9);
      });
      onNotify(`已上传并勾选 ${res.created.length} 张配图`);
    } catch (err) {
      onNotify((err as Error).message || "上传配图失败");
    } finally {
      setUploading(false);
    }
  };

  const handleImportDraft = (draftIdStr: string) => {
    if (!draftIdStr) return;
    const found = drafts.find((d) => d.id === Number(draftIdStr));
    if (!found) return;
    setTitle(found.selectedTitle);
    setBody(found.body);
    setTags(found.tags.length > 0 ? found.tags : ["蝴蝶标本"]);
    setSourceDraftId(found.id);
    if (sourceModule === "manual") {
      setSourceModule("draft");
    }
    onNotify(`已载入草稿「${found.selectedTitle.slice(0, 14)}」的文案`);
  };

  const handleAddTag = () => {
    const cleaned = newTag.replace(/^#+/, "").trim();
    if (!cleaned) return;
    if (!tags.includes(cleaned)) {
      setTags((prev) => [...prev, cleaned]);
    }
    setNewTag("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) {
      onNotify("请先填写小红书标题或正文");
      return;
    }
    setSaving(true);
    try {
      const created = await apiRequest<FinishedPost>("/api/finished-posts", {
        method: "POST",
        body: JSON.stringify({
          sourceModule,
          sourceDraftId,
          title: title.trim() || "未命名小红书成品文案",
          body,
          tags,
          images: selectedImages,
          publishStatus,
        }),
      });
      onSaved(created);
      onClose();
    } catch (err) {
      onNotify((err as Error).message || "保存成品文案失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title="合成小红书成品文案"
      maxWidth="780px"
      footer={
        <>
          <span className="wb-hint" style={{ marginInlineEnd: "auto" }}>
            已选 {selectedImages.length} 张配图
            {selectedImages.length > 0 ? "（第 1 张为封面）" : ""}
          </span>
          <button type="button" className="wb-btn" onClick={onClose}>
            取消
          </button>
          <button
            type="submit"
            form={formId}
            id="btn-confirm-save-finished-post"
            className="wb-btn wb-btn-primary"
            disabled={saving || uploading}
          >
            <Layers size={15} />
            {saving ? "保存中..." : "保存到成品文案"}
          </button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => void handleSubmit(e)}
        style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
      >
        {/* Section 1: Pick Adjusted Photos (1-9) */}
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.5rem",
              flexWrap: "wrap",
              marginBlockEnd: "0.55rem",
            }}
          >
            <div>
              <div className="wb-section-kicker">01 选择调整好的配图（最多 9 张）</div>
              <p className="wb-hint">
                默认使用「帖子配图」中调整好的最新成图，按勾选顺序排列，第 1 张作为小红书封面。
              </p>
            </div>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              <button
                type="button"
                className="wb-btn wb-btn-ghost wb-btn-sm"
                disabled={uploading}
                onClick={() => uploadInputRef.current?.click()}
              >
                <ImagePlus size={14} />
                {uploading ? "上传中..." : "直接上传配图"}
              </button>
              <button
                type="button"
                className="wb-btn wb-btn-soft wb-btn-sm"
                onClick={() => {
                  onClose();
                  onOpenPhotoStudio();
                }}
              >
                <Wand2 size={13} />
                去 AI 调图
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                className="visually-hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length > 0) void handleQuickUploadPhotos(files);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {photos.length === 0 ? (
            <div
              className="wb-card-subtle"
              style={{
                textAlign: "center",
                paddingBlock: "1.4rem",
                border: "1px dashed var(--border-strong)",
              }}
            >
              <p className="wb-hint" style={{ marginBlockEnd: "0.65rem" }}>
                「帖子配图」中还没有图片，可直接在此上传，或先去「帖子配图」做 AI 调光换背景。
              </p>
              <button
                type="button"
                className="wb-btn wb-btn-sm"
                onClick={() => uploadInputRef.current?.click()}
              >
                <ImagePlus size={14} />
                上传帖子配图
              </button>
            </div>
          ) : (
            <div className="wb-photo-choice-grid" role="group" aria-label="从帖子配图勾选">
              {photos.map((photo) => {
                const pickedIdx = selectedImages.findIndex(
                  (img) =>
                    img.photoId === photo.id || img.url === photo.currentUrl
                );
                const isSelected = pickedIdx >= 0;
                const isEdited =
                  photo.currentUrl !== photo.originalUrl ||
                  photo.edits.length > 0;
                return (
                  <label
                    key={photo.id}
                    className="wb-photo-choice-card"
                  >
                    <input
                      type="checkbox"
                      className="visually-hidden"
                      checked={isSelected}
                      onChange={() => togglePhoto(photo)}
                    />
                    <img src={photo.currentUrl} alt={photo.title} />
                    <span className="wb-photo-choice-check" aria-hidden="true">
                      {isSelected ? (
                        pickedIdx === 0 ? (
                          "封面"
                        ) : (
                          `#${pickedIdx + 1}`
                        )
                      ) : (
                        <Check size={11} />
                      )}
                    </span>
                    {isEdited ? (
                      <span className="wb-photo-choice-edited">
                        <Sparkles size={10} />
                        AI 调图
                      </span>
                    ) : null}
                    <span className="wb-photo-choice-title">{photo.title}</span>
                  </label>
                );
              })}
            </div>
          )}

          {/* Selected Ordered Filmstrip */}
          {selectedImages.length > 0 ? (
            <div style={{ marginBlockStart: "0.75rem" }}>
              <div className="wb-hint" style={{ marginBlockEnd: "0.35rem" }}>
                已选配图顺序（可设为封面或微调顺序）：
              </div>
              <div className="wb-selected-strip">
                {selectedImages.map((img, idx) => (
                  <div key={`${img.url}-${idx}`} className="wb-selected-chip">
                    <img src={img.url} alt={img.label || `图 ${idx + 1}`} />
                    <div className="wb-selected-chip-meta">
                      <span style={{ fontWeight: 600, fontSize: "0.73rem" }}>
                        {idx === 0 ? "封面首图" : `图 ${idx + 1}`}
                      </span>
                      <div className="wb-selected-chip-actions">
                        {idx > 0 ? (
                          <button
                            type="button"
                            className="wb-icon-mini"
                            title="设为封面"
                            aria-label={`将第 ${idx + 1} 张设为封面`}
                            onClick={() => setAsCover(idx)}
                          >
                            <Star size={11} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="wb-icon-mini"
                          title="左移"
                          aria-label="左移"
                          disabled={idx === 0}
                          onClick={() => moveImage(idx, -1)}
                        >
                          <ArrowLeft size={11} />
                        </button>
                        <button
                          type="button"
                          className="wb-icon-mini"
                          title="右移"
                          aria-label="右移"
                          disabled={idx === selectedImages.length - 1}
                          onClick={() => moveImage(idx, 1)}
                        >
                          <ArrowRight size={11} />
                        </button>
                        <button
                          type="button"
                          className="wb-icon-mini"
                          title="移除"
                          aria-label="移除配图"
                          onClick={() => removeImageAt(idx)}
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
        </div>

        <hr className="wb-divider" style={{ marginBlock: "0.15rem" }} />

        {/* Section 2: Copy Confirmation */}
        <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.65rem",
              flexWrap: "wrap",
            }}
          >
            <div className="wb-section-kicker">02 确认帖子文案</div>

            {drafts.length > 0 ? (
              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <label htmlFor={draftPickId} className="wb-hint">
                  快捷导入：
                </label>
                <select
                  id={draftPickId}
                  className="wb-select"
                  style={{
                    width: "auto",
                    maxWidth: "250px",
                    padding: "0.24rem 0.55rem",
                    fontSize: "0.78rem",
                  }}
                  defaultValue=""
                  onChange={(e) => {
                    handleImportDraft(e.target.value);
                    e.target.value = "";
                  }}
                >
                  <option value="">从草稿库导入一篇文案...</option>
                  {drafts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.selectedTitle.slice(0, 26)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div className="wb-field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor={titleId} className="wb-label">
              <span>小红书标题</span>
              <span
                className="wb-hint"
                style={{
                  color:
                    title.length > 20 ? "var(--accent-amber)" : "var(--ink-muted)",
                }}
              >
                {title.length} / 20 字
              </span>
            </label>
            <input
              id={titleId}
              type="text"
              className="wb-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="输入最终定稿的小红书标题..."
            />
          </div>

          <div className="wb-field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor={bodyId} className="wb-label">
              <span>小红书正文</span>
              <span className="wb-hint">{body.length} 字</span>
            </label>
            <textarea
              id={bodyId}
              rows={6}
              className="wb-textarea"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="输入或微调小红书正文内容..."
            />
          </div>

          <div>
            <div className="wb-label" style={{ marginBlockEnd: "0.35rem" }}>
              <span>话题标签</span>
              <div className="wb-segmented" role="group" aria-label="初始发布状态">
                <button
                  type="button"
                  aria-pressed={publishStatus === "ready"}
                  onClick={() => setPublishStatus("ready")}
                >
                  待发布
                </button>
                <button
                  type="button"
                  aria-pressed={publishStatus === "published"}
                  onClick={() => setPublishStatus("published")}
                >
                  已发布
                </button>
              </div>
            </div>
            <div className="wb-chip-row">
              {tags.map((tag) => (
                <span key={tag} className="wb-pill wb-pill-forest">
                  #{tag}
                  <button
                    type="button"
                    onClick={() =>
                      setTags((prev) => prev.filter((t) => t !== tag))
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
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
                <label htmlFor={tagInputId} className="visually-hidden">
                  添加话题标签
                </label>
                <input
                  id={tagInputId}
                  type="text"
                  className="wb-input"
                  style={{ width: "136px", paddingBlock: "0.22rem", fontSize: "0.78rem" }}
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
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
                  placeholder="+ 话题回车"
                />
                {newTag.trim() ? (
                  <button
                    type="button"
                    className="wb-btn wb-btn-ghost wb-btn-sm"
                    onClick={handleAddTag}
                  >
                    <Plus size={12} />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </form>
    </NativeDialog>
  );
}
