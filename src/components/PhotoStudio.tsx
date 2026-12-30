"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Check,
  Columns2,
  Download,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  Trash2,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { apiRequest, shouldSubmitOnEnter } from "@/lib/ui-helpers";
import type {
  PhotoAspectRatio,
  PostPhoto,
  PublicAppSettings,
} from "@/lib/types";

interface PhotoStudioProps {
  photos: PostPhoto[];
  settings: PublicAppSettings;
  activeCoverUrl?: string;
  onPhotosChanged: (next: PostPhoto[]) => void;
  onUseAsCover: (url: string) => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

const PHOTO_ADJUST_PRESETS = [
  "增强蓝闪蝶翅面的金属钴蓝结构色光泽，补充柔和窗边侧逆光，更有高级通透感",
  "去除玻璃反光与背景桌面杂物，保留真实蝴蝶标本与实木框质感，让画面更干净极简",
  "把背景换成清晨暖阳下的黑胡桃木书桌，边缘点缀柔和尤加利叶光影，适配小红书家居美学封面",
  "调成温润的日系自然博物胶片色调，轻微提亮暗部木纹细节，提升整体高级氛围",
  "优化居中与留白构图，突出蝴蝶标本主体视觉焦点，更适合作为小红书 3:4 封面首图",
  "强化微距质感细节与柔和景深虚化，突出手工装裱工艺与拉丁学名黄铜铭牌仪式感",
];

const ASPECT_OPTIONS: Array<{ value: PhotoAspectRatio; label: string }> = [
  { value: "keep", label: "保持原图比例" },
  { value: "3:4", label: "3:4 小红书竖图" },
  { value: "1:1", label: "1:1 方形" },
  { value: "4:5", label: "4:5 精装竖图" },
  { value: "16:9", label: "16:9 横图" },
];

export function PhotoStudio({
  photos,
  settings,
  activeCoverUrl,
  onPhotosChanged,
  onUseAsCover,
  onMissingApiKey,
  onNotify,
}: PhotoStudioProps) {
  const fileInputId = useId();
  const instructionId = useId();
  const titleInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedPhotoId, setSelectedPhotoId] = useState<number | null>(
    photos[0]?.id ?? null
  );
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(false);

  const [viewMode, setViewMode] = useState<"result" | "compare" | "original">(
    "result"
  );
  const [baseSource, setBaseSource] = useState<"current" | "original">(
    "current"
  );
  const [aspectRatio, setAspectRatio] = useState<PhotoAspectRatio>("keep");
  const [instruction, setInstruction] = useState("");
  const [titleDraft, setTitleDraft] = useState("");

  useEffect(() => {
    if (!selectedPhotoId && photos[0]) {
      setSelectedPhotoId(photos[0].id);
    } else if (
      selectedPhotoId &&
      !photos.some((p) => p.id === selectedPhotoId)
    ) {
      setSelectedPhotoId(photos[0]?.id ?? null);
    }
  }, [photos, selectedPhotoId]);

  const activePhoto = photos.find((p) => p.id === selectedPhotoId) || null;

  useEffect(() => {
    if (activePhoto) {
      setTitleDraft(activePhoto.title);
      if (activePhoto.edits.length === 0 && viewMode === "compare") {
        setViewMode("result");
      }
    }
  }, [activePhoto, viewMode]);

  const uploadPhotos = useCallback(
    async (files: File[]) => {
      const valid = files.filter((f) => f.type.startsWith("image/"));
      if (valid.length === 0) {
        onNotify("请上传 PNG / JPG / WebP 格式的实拍照片");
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
        if (res.created[0]) {
          setSelectedPhotoId(res.created[0].id);
          setViewMode("result");
        }
        onNotify(`已上传 ${res.created.length} 张我拍摄的帖子配图`);
      } catch (err) {
        onNotify((err as Error).message || "上传实拍配图失败");
      } finally {
        setUploading(false);
      }
    },
    [onNotify, onPhotosChanged]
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
        void uploadPhotos(imgFiles);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [uploadPhotos]);

  const handleRenamePhoto = async () => {
    if (!activePhoto) return;
    const clean = titleDraft.trim();
    if (!clean || clean === activePhoto.title) return;
    try {
      const updated = await apiRequest<PostPhoto>(
        `/api/photos/${activePhoto.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ title: clean }),
        }
      );
      onPhotosChanged(
        photos.map((p) => (p.id === updated.id ? updated : p))
      );
      onNotify("配图名称已保存");
    } catch (err) {
      onNotify((err as Error).message || "重命名失败");
    }
  };

  const handleSwitchVersion = async (targetUrl: string) => {
    if (!activePhoto || activePhoto.currentUrl === targetUrl) return;
    try {
      const updated = await apiRequest<PostPhoto>(
        `/api/photos/${activePhoto.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ currentUrl: targetUrl }),
        }
      );
      onPhotosChanged(
        photos.map((p) => (p.id === updated.id ? updated : p))
      );
      onNotify("已切换当前展示版本");
    } catch (err) {
      onNotify((err as Error).message || "切换版本失败");
    }
  };

  const handleDeletePhoto = async (id: number) => {
    try {
      await apiRequest(`/api/photos/${id}`, { method: "DELETE" });
      const next = photos.filter((p) => p.id !== id);
      onPhotosChanged(next);
      if (selectedPhotoId === id) {
        setSelectedPhotoId(next[0]?.id ?? null);
      }
      onNotify("已移除该实拍配图");
    } catch (err) {
      onNotify((err as Error).message || "删除配图失败");
    }
  };

  const handleDeleteEdit = async (photoId: number, editId: number) => {
    try {
      const res = await apiRequest<{ photo: PostPhoto }>(
        `/api/photos/${photoId}?editId=${editId}`,
        { method: "DELETE" }
      );
      onPhotosChanged(
        photos.map((p) => (p.id === res.photo.id ? res.photo : p))
      );
      onNotify("已移除该条调图记录");
    } catch (err) {
      onNotify((err as Error).message || "删除记录失败");
    }
  };

  const handleApplyAIAdjust = async () => {
    if (!activePhoto) {
      onNotify("请先上传一张您拍摄的帖子配图");
      return;
    }
    if (!instruction.trim()) {
      onNotify("请输入您的图片调整要求，或点选下方快捷修图指令");
      return;
    }
    if (!settings.hasActiveApiKey) {
      onMissingApiKey();
      return;
    }
    setEditing(true);
    try {
      const res = await apiRequest<{ photo: PostPhoto }>(
        `/api/photos/${activePhoto.id}/edit`,
        {
          method: "POST",
          body: JSON.stringify({
            instruction: instruction.trim(),
            baseSource,
            aspectRatio,
          }),
        }
      );
      onPhotosChanged(
        photos.map((p) => (p.id === res.photo.id ? res.photo : p))
      );
      setViewMode("compare");
      setInstruction("");
      onNotify("AI 配图调整完成，可并排对比原图与成图或继续微调");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "AI 调整图片失败");
      }
    } finally {
      setEditing(false);
    }
  };

  const hasEdits = Boolean(activePhoto && activePhoto.edits.length > 0);
  const currentEdit = activePhoto?.edits.find(
    (e) => e.resultUrl === activePhoto.currentUrl
  );

  return (
    <div className="wb-split-studio">
      {/* Left Column: Upload Own Photos & Photo List */}
      <section
        className="wb-card"
        aria-label="上传与管理我拍摄的帖子配图"
        style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
      >
        <div>
          <h2 style={{ fontSize: "1rem", fontWeight: 600, marginBlockEnd: "0.2rem" }}>
            1. 上传我拍摄的帖子配图
          </h2>
          <p className="wb-hint">
            上传您实拍的蝴蝶标本照片（支持拖拽、点击或 <code>Ctrl+V</code> 粘贴），在右侧输入任意修图要求让 AI 调整。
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
            if (dropped.length > 0) void uploadPhotos(dropped);
          }}
        >
          <UploadCloud
            size={26}
            style={{ color: "var(--accent-forest)", marginBlockEnd: "0.35rem" }}
          />
          <div style={{ fontSize: "0.88rem", fontWeight: 500 }}>
            {uploading ? "正在上传实拍配图..." : "点击上传或拖拽您拍摄的标本配图"}
          </div>
          <div className="wb-hint">支持 PNG / JPG / WebP（单张 ≤ 10MB，可批量上传）</div>
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="visually-hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) void uploadPhotos(files);
              e.target.value = "";
            }}
          />
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className="wb-label" style={{ margin: 0 }}>
            我的实拍配图库（{photos.length} 张）
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.5rem",
            maxHeight: "520px",
            overflowY: "auto",
          }}
        >
          {photos.length === 0 ? (
            <div className="wb-card-subtle" style={{ textAlign: "center", paddingBlock: "1.4rem" }}>
              <p className="wb-hint">还没有上传实拍配图，点击上方区域上传您的标本照片。</p>
            </div>
          ) : (
            photos.map((photo) => {
              const isSelected = photo.id === activePhoto?.id;
              const isCover = activeCoverUrl === photo.currentUrl;
              return (
                <div
                  key={photo.id}
                  className="wb-photo-list-item"
                  data-active={isSelected ? "true" : "false"}
                  onClick={() => setSelectedPhotoId(photo.id)}
                >
                  <img
                    src={photo.currentUrl}
                    alt={photo.title}
                    className="wb-photo-list-thumb"
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "0.86rem",
                        fontWeight: 600,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {photo.title}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: "0.35rem",
                        marginBlockStart: "0.25rem",
                        flexWrap: "wrap",
                      }}
                    >
                      <span className="wb-pill">
                        {photo.edits.length > 0
                          ? `已调 ${photo.edits.length} 版`
                          : "原图"}
                      </span>
                      {isCover ? (
                        <span className="wb-pill wb-pill-forest">当前封面</span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="wb-btn wb-btn-ghost wb-btn-sm"
                    style={{ padding: "0.2rem", minHeight: "26px" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeletePhoto(photo.id);
                    }}
                    aria-label={`删除配图 ${photo.title}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Right Column: Visual Preview, Comparison & AI Adjustment Studio */}
      <section aria-label="配图调整与效果对比区">
        {!activePhoto ? (
          <div className="wb-card" style={{ textAlign: "center", paddingBlock: "4rem" }}>
            <ImageIcon
              size={36}
              style={{ color: "var(--ink-muted)", marginBlockEnd: "0.6rem" }}
            />
            <p className="wb-hint">请从左侧上传或选择一张您拍摄的蝴蝶标本配图开始调整</p>
          </div>
        ) : (
          <div className="wb-card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {/* Top Toolbar */}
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
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flex: "1 1 220px" }}>
                <label htmlFor={titleInputId} className="visually-hidden">
                  配图名称
                </label>
                <input
                  id={titleInputId}
                  type="text"
                  className="wb-input"
                  style={{ paddingBlock: "0.36rem", fontWeight: 600 }}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => void handleRenamePhoto()}
                  onKeyDown={(e) => {
                    if (
                      shouldSubmitOnEnter({
                        key: e.key,
                        shiftKey: e.shiftKey,
                        isComposing: e.nativeEvent.isComposing,
                        keyCode: e.nativeEvent.keyCode,
                      })
                    ) {
                      e.currentTarget.blur();
                    }
                  }}
                />
              </div>

              <div role="toolbar" aria-label="图片视图与操作" style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`wb-btn wb-btn-sm ${viewMode === "result" ? "wb-btn-soft" : "wb-btn-ghost"}`}
                  aria-pressed={viewMode === "result"}
                  onClick={() => setViewMode("result")}
                >
                  当前成图
                </button>
                <button
                  type="button"
                  className={`wb-btn wb-btn-sm ${viewMode === "compare" ? "wb-btn-soft" : "wb-btn-ghost"}`}
                  aria-pressed={viewMode === "compare"}
                  disabled={!hasEdits}
                  onClick={() => setViewMode("compare")}
                >
                  <Columns2 size={14} />
                  原图对比
                </button>
                <button
                  type="button"
                  className={`wb-btn wb-btn-sm ${viewMode === "original" ? "wb-btn-soft" : "wb-btn-ghost"}`}
                  aria-pressed={viewMode === "original"}
                  onClick={() => setViewMode("original")}
                >
                  仅看原图
                </button>
                <a
                  href={activePhoto.currentUrl}
                  download={`${activePhoto.title}.png`}
                  className="wb-btn wb-btn-sm"
                  style={{ textDecoration: "none" }}
                >
                  <Download size={14} />
                  下载成图
                </a>
                <button
                  type="button"
                  className="wb-btn wb-btn-sm wb-btn-soft"
                  onClick={() => onUseAsCover(activePhoto.currentUrl)}
                >
                  <Check size={14} />
                  用作帖子封面预览
                </button>
              </div>
            </div>

            {/* Visual Stage */}
            <div className="wb-photo-stage">
              {viewMode === "compare" && hasEdits ? (
                <div className="wb-compare-grid">
                  <figure className="wb-compare-pane">
                    <figcaption className="wb-compare-caption">拍摄原图</figcaption>
                    <img src={activePhoto.originalUrl} alt="拍摄原图" />
                  </figure>
                  <figure className="wb-compare-pane">
                    <figcaption className="wb-compare-caption wb-compare-caption-accent">
                      AI 调整后成图
                    </figcaption>
                    <img src={activePhoto.currentUrl} alt="AI 调整后成图" />
                  </figure>
                </div>
              ) : (
                <figure className="wb-single-photo-frame">
                  <img
                    src={
                      viewMode === "original"
                        ? activePhoto.originalUrl
                        : activePhoto.currentUrl
                    }
                    alt={activePhoto.title}
                  />
                  <figcaption className="wb-hint" style={{ marginBlockStart: "0.45rem", textAlign: "center" }}>
                    {viewMode === "original" || !currentEdit
                      ? "当前显示：拍摄原图"
                      : `当前版本要求：「${currentEdit.instruction}」（模型：${currentEdit.modelUsed}）`}
                  </figcaption>
                </figure>
              )}
              {currentEdit?.aiNote ? (
                <div className="wb-formula-bar" style={{ marginBlockStart: "0.75rem" }}>
                  <strong>AI 调图说明：</strong>
                  {currentEdit.aiNote}
                </div>
              ) : null}
            </div>

            {/* AI Adjustment Instruction Form */}
            <div className="wb-card-subtle" style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "0.5rem",
                }}
              >
                <label htmlFor={instructionId} className="wb-label" style={{ margin: 0 }}>
                  <span>2. 输入您想如何调整这张帖子配图</span>
                </label>
                <span className="wb-pill">修图模型：{settings.activeImageModelDisplay}</span>
              </div>

              <textarea
                id={instructionId}
                rows={3}
                className="wb-textarea"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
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
                    void handleApplyAIAdjust();
                  }
                }}
                placeholder="例如：把杂乱的背景换成暖阳下的黑胡桃木书桌，去掉玻璃上的反光，增强蓝闪蝶翅膀的钴蓝金属光泽，整体调成小红书高级博物风..."
              />

              {/* Quick butterfly specimen adjustment presets */}
              <div>
                <div className="wb-hint" style={{ marginBlockEnd: "0.35rem" }}>
                  蝴蝶标本常用调图指令（点击填入，可再补充细节）：
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                  {PHOTO_ADJUST_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="wb-btn wb-btn-sm"
                      style={{
                        fontSize: "0.75rem",
                        padding: "0.22rem 0.6rem",
                        minHeight: "28px",
                        whiteSpace: "normal",
                        textAlign: "start",
                      }}
                      onClick={() =>
                        setInstruction((prev) =>
                          prev.trim() ? `${prev.trim()}；${preset}` : preset
                        )
                      }
                    >
                      + {preset.slice(0, 22)}…
                    </button>
                  ))}
                </div>
              </div>

              {/* Base image & Aspect ratio controls */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.75rem",
                  flexWrap: "wrap",
                  paddingBlockStart: "0.35rem",
                  borderBlockStart: "1px solid var(--border-hairline)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                  <span className="wb-hint">画幅比例：</span>
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`wb-btn wb-btn-sm ${
                        aspectRatio === opt.value ? "wb-btn-soft" : "wb-btn-ghost"
                      }`}
                      style={{ minHeight: "28px", fontSize: "0.77rem" }}
                      onClick={() => setAspectRatio(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {hasEdits ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                    <span className="wb-hint">调图底图：</span>
                    <button
                      type="button"
                      className={`wb-btn wb-btn-sm ${
                        baseSource === "current" ? "wb-btn-soft" : "wb-btn-ghost"
                      }`}
                      style={{ minHeight: "28px", fontSize: "0.77rem" }}
                      onClick={() => setBaseSource("current")}
                    >
                      基于当前成图继续调
                    </button>
                    <button
                      type="button"
                      className={`wb-btn wb-btn-sm ${
                        baseSource === "original" ? "wb-btn-soft" : "wb-btn-ghost"
                      }`}
                      style={{ minHeight: "28px", fontSize: "0.77rem" }}
                      onClick={() => setBaseSource("original")}
                    >
                      <RotateCcw size={12} />
                      基于原图重调
                    </button>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                id="btn-run-photo-edit"
                className="wb-btn wb-btn-primary"
                style={{ width: "100%", paddingBlock: "0.7rem" }}
                disabled={editing || uploading}
                onClick={() => void handleApplyAIAdjust()}
              >
                {editing ? <Sparkles size={16} /> : <Wand2 size={16} />}
                {editing
                  ? "AI 正在按您的要求精修配图（约需 10–30 秒）..."
                  : "AI 按要求调整这张帖子配图"}
              </button>
            </div>

            {/* Version History Strip */}
            <div>
              <div className="wb-label" style={{ marginBlockEnd: "0.45rem" }}>
                <span>调整版本记录（点击切换对比或继续微调）</span>
                <span className="wb-hint">共 {activePhoto.edits.length + 1} 个版本</span>
              </div>
              <div className="wb-version-strip">
                <button
                  type="button"
                  className="wb-version-card"
                  data-active={
                    activePhoto.currentUrl === activePhoto.originalUrl
                      ? "true"
                      : "false"
                  }
                  onClick={() => void handleSwitchVersion(activePhoto.originalUrl)}
                >
                  <img src={activePhoto.originalUrl} alt="拍摄原图" />
                  <span>拍摄原图</span>
                </button>

                {activePhoto.edits.map((ed, idx) => (
                  <div
                    key={ed.id}
                    className="wb-version-card"
                    data-active={
                      activePhoto.currentUrl === ed.resultUrl ? "true" : "false"
                    }
                    onClick={() => void handleSwitchVersion(ed.resultUrl)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void handleSwitchVersion(ed.resultUrl);
                      }
                    }}
                  >
                    <img src={ed.resultUrl} alt={`调整版 ${idx + 1}`} />
                    <span title={ed.instruction}>
                      第 {idx + 1} 版：{ed.instruction.slice(0, 12)}
                      {ed.instruction.length > 12 ? "…" : ""}
                    </span>
                    <button
                      type="button"
                      className="wb-thumb-remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteEdit(activePhoto.id, ed.id);
                      }}
                      aria-label={`删除第 ${idx + 1} 版`}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
