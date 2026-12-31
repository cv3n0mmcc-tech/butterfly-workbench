"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Check,
  Columns2,
  Download,
  Layers,
  Plus,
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
  isActive: boolean;
  photos: PostPhoto[];
  settings: PublicAppSettings;
  activeCoverUrl?: string;
  onPhotosChanged: (next: PostPhoto[]) => void;
  onUseAsCover: (url: string) => void;
  onComposeWithPhoto: (photo: PostPhoto) => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

const QUICK_PHOTO_TWEAKS = [
  {
    label: "去玻璃反光与杂物",
    prompt: "去除玻璃反光与桌面杂物，忠实保留真实蝴蝶标本与木框质感，画面更干净极简",
  },
  {
    label: "暖阳黑胡桃木书桌",
    prompt: "把背景换成清晨暖阳下的黑胡桃木书桌，边缘点缀柔和尤加利叶光影，适合小红书家居美学封面",
  },
  {
    label: "增强蝶翼金属光泽",
    prompt: "增强蓝闪蝶翅面的金属钴蓝结构色光泽，补充柔和窗边侧逆光，通透高级",
  },
  {
    label: "日系博物胶片色调",
    prompt: "调成温润的日系自然博物胶片色调，微提暗部木纹细节，突出手工装裱质感",
  },
];

const ASPECT_OPTIONS: Array<{ value: PhotoAspectRatio; label: string }> = [
  { value: "keep", label: "原比例" },
  { value: "3:4", label: "3:4 竖图" },
  { value: "1:1", label: "1:1 方形" },
  { value: "4:5", label: "4:5 竖图" },
  { value: "16:9", label: "16:9 横图" },
];

export function PhotoStudio({
  isActive,
  photos,
  settings,
  activeCoverUrl,
  onPhotosChanged,
  onUseAsCover,
  onComposeWithPhoto,
  onMissingApiKey,
  onNotify,
}: PhotoStudioProps) {
  const fileInputId = useId();
  const instructionId = useId();
  const titleInputId = useId();
  const aspectSelectId = useId();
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

  const activePhoto =
    photos.find((p) => p.id === selectedPhotoId) || photos[0] || null;
  const activePhotoId = activePhoto?.id ?? null;
  const activePhotoTitle = activePhoto?.title ?? "";
  const activePhotoEditCount = activePhoto?.edits.length ?? 0;

  useEffect(() => {
    if (activePhotoId !== null) {
      setTitleDraft(activePhotoTitle);
    }
  }, [activePhotoId, activePhotoTitle]);

  useEffect(() => {
    if (activePhotoId !== null && activePhotoEditCount === 0 && viewMode === "compare") {
      setViewMode("result");
    }
  }, [activePhotoId, activePhotoEditCount, viewMode]);

  const uploadPhotos = useCallback(
    async (files: File[]) => {
      const valid = files.filter((f) => f.type.startsWith("image/"));
      if (valid.length === 0) {
        onNotify("请上传 PNG / JPG / WebP 格式照片");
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
        onNotify(`已上传 ${res.created.length} 张实拍配图`);
      } catch (err) {
        onNotify((err as Error).message || "上传配图失败");
      } finally {
        setUploading(false);
      }
    },
    [onNotify, onPhotosChanged]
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
        void uploadPhotos(imgFiles);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [isActive, uploadPhotos]);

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
      onNotify("已切换版本");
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
      onNotify("已移除配图");
    } catch (err) {
      onNotify((err as Error).message || "删除失败");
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
      onNotify("已删除该调图版本");
    } catch (err) {
      onNotify((err as Error).message || "删除失败");
    }
  };

  const handleApplyAIAdjust = async () => {
    if (!activePhoto) {
      onNotify("请先上传一张您拍摄的帖子配图");
      return;
    }
    if (!instruction.trim()) {
      onNotify("请输入图片调整要求");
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
      onNotify("AI 配图调整完成");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "AI 调图失败");
      }
    } finally {
      setEditing(false);
    }
  };

  const hasEdits = Boolean(activePhoto && activePhoto.edits.length > 0);
  const currentEdit = activePhoto?.edits.find(
    (e) => e.resultUrl === activePhoto.currentUrl
  );

  const renderHiddenFileInput = () => (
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
  );

  if (photos.length === 0) {
    return (
      <div className="wb-focus-shell">
        <section className="wb-card" aria-label="上传实拍帖子配图">
          <div style={{ marginBlockEnd: "1.1rem" }}>
            <h3
              style={{
                fontFamily: "var(--font-serif)",
                fontSize: "1.1rem",
                fontWeight: 600,
                marginBlockEnd: "0.25rem",
              }}
            >
              上传您拍摄的帖子配图
            </h3>
            <p className="wb-hint">
              拖拽、选择或直接按 <code>Ctrl+V</code> 粘贴您拍摄的蝴蝶标本照片，随后输入要求让 AI 调整光线、背景与封面氛围。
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
              size={24}
              style={{ color: "var(--accent-forest)", marginBlockEnd: "0.4rem" }}
            />
            <div style={{ fontSize: "0.9rem", fontWeight: 500 }}>
              {uploading ? "正在上传..." : "点击上传或拖拽实拍配图"}
            </div>
            <div className="wb-hint" style={{ marginBlockStart: "0.2rem" }}>
              PNG / JPG / WebP · 每次最多 8 张 · 支持 Ctrl+V 粘贴
            </div>
            {renderHiddenFileInput()}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div
      className="wb-photo-layout"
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
      {/* Slim Left Filmstrip Rail */}
      <aside className="wb-photo-rail" aria-label="我的实拍配图列表">
        <button
          type="button"
          className="wb-btn wb-btn-primary"
          style={{ width: "100%" }}
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          <Plus size={15} />
          {uploading ? "上传中..." : "上传实拍配图"}
        </button>
        {renderHiddenFileInput()}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.25rem",
            maxHeight: "calc(100dvh - 180px)",
            overflowY: "auto",
          }}
        >
          {photos.map((photo) => {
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
                      fontSize: "0.82rem",
                      fontWeight: isSelected ? 600 : 500,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {photo.title}
                  </div>
                  <div className="wb-hint" style={{ fontSize: "0.72rem" }}>
                    {photo.edits.length > 0 ? `${photo.edits.length} 次调整` : "原图"}
                    {isCover ? " · 封面" : ""}
                  </div>
                </div>
                <button
                  type="button"
                  className="wb-btn wb-btn-ghost wb-btn-sm"
                  style={{ padding: "0.18rem", minHeight: "24px", opacity: 0.6 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeletePhoto(photo.id);
                  }}
                  aria-label={`删除 ${photo.title}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })}
        </div>
        {dragging ? (
          <div className="wb-hint" style={{ textAlign: "center", color: "var(--accent-forest)" }}>
            松开即可上传配图
          </div>
        ) : null}
      </aside>

      {/* Main Gallery Canvas + Bottom AI Prompt Dock */}
      <section aria-label="实拍配图预览与AI调图工作区">
        {!activePhoto ? null : (
          <div className="wb-card" style={{ display: "flex", flexDirection: "column", gap: "1.15rem" }}>
            {/* Minimal Top Bar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.75rem",
                flexWrap: "wrap",
              }}
            >
              <label htmlFor={titleInputId} className="visually-hidden">
                配图名称
              </label>
              <input
                id={titleInputId}
                type="text"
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
                style={{
                  border: "none",
                  background: "transparent",
                  fontFamily: "var(--font-serif)",
                  fontSize: "1rem",
                  fontWeight: 600,
                  padding: "0.2rem 0.25rem",
                  minWidth: "180px",
                  flex: "1 1 200px",
                }}
              />

              <div
                role="toolbar"
                aria-label="视图与图片操作"
                style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}
              >
                <div className="wb-segmented" role="group" aria-label="显示模式">
                  <button
                    type="button"
                    aria-pressed={viewMode === "result"}
                    onClick={() => setViewMode("result")}
                  >
                    成图
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === "compare"}
                    disabled={!hasEdits}
                    onClick={() => setViewMode("compare")}
                  >
                    <Columns2 size={13} />
                    对比
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === "original"}
                    onClick={() => setViewMode("original")}
                  >
                    原图
                  </button>
                </div>

                <a
                  href={activePhoto.currentUrl}
                  download={`${activePhoto.title}.png`}
                  className="wb-btn wb-btn-ghost wb-btn-sm"
                  style={{ textDecoration: "none" }}
                >
                  <Download size={14} />
                  下载
                </a>

                <button
                  type="button"
                  className="wb-btn wb-btn-soft wb-btn-sm"
                  onClick={() => onUseAsCover(activePhoto.currentUrl)}
                >
                  <Check size={13} />
                  设为封面
                </button>

                <button
                  type="button"
                  id="btn-photo-compose-finished"
                  className="wb-btn wb-btn-primary wb-btn-sm"
                  onClick={() => onComposeWithPhoto(activePhoto)}
                >
                  <Layers size={13} />
                  合成成品文案
                </button>
              </div>
            </div>

            {/* Hero Gallery Stage */}
            <div className="wb-gallery-stage">
              {viewMode === "compare" && hasEdits ? (
                <div className="wb-compare-grid">
                  <figure className="wb-compare-pane">
                    <img src={activePhoto.originalUrl} alt="拍摄原图" />
                    <figcaption className="wb-hint">拍摄原图</figcaption>
                  </figure>
                  <figure className="wb-compare-pane">
                    <img src={activePhoto.currentUrl} alt="AI 调整后" />
                    <figcaption className="wb-formula-line" style={{ fontSize: "0.76rem" }}>
                      AI 调整后
                    </figcaption>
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
                  {currentEdit && viewMode !== "original" ? (
                    <figcaption className="wb-hint" style={{ marginBlockStart: "0.65rem" }}>
                      {currentEdit.instruction}
                    </figcaption>
                  ) : null}
                </figure>
              )}
            </div>

            {/* Sleek Bottom AI Adjustment Dock */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
              <label htmlFor={instructionId} className="visually-hidden">
                输入配图调整要求
              </label>
              <div className="wb-ai-dock">
                <Wand2
                  size={16}
                  style={{ color: "var(--accent-forest)", flexShrink: 0 }}
                />
                <input
                  id={instructionId}
                  type="text"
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
                  placeholder="输入调图要求（如：换暖阳胡桃木书桌、去玻璃反光、增强蓝闪蝶金属光泽）..."
                />
                <button
                  type="button"
                  id="btn-run-photo-edit"
                  className="wb-btn wb-btn-primary wb-btn-sm"
                  disabled={editing || uploading}
                  onClick={() => void handleApplyAIAdjust()}
                >
                  <Sparkles size={13} />
                  {editing ? "调图中..." : "AI 调图"}
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.75rem",
                  flexWrap: "wrap",
                }}
              >
                <div className="wb-chip-row">
                  {QUICK_PHOTO_TWEAKS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      className="wb-quiet-chip"
                      onClick={() =>
                        setInstruction((prev) =>
                          prev.trim()
                            ? `${prev.trim()}；${item.prompt}`
                            : item.prompt
                        )
                      }
                    >
                      + {item.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <label htmlFor={aspectSelectId} className="visually-hidden">
                    输出比例
                  </label>
                  <select
                    id={aspectSelectId}
                    className="wb-select"
                    style={{
                      width: "auto",
                      padding: "0.22rem 0.55rem",
                      fontSize: "0.78rem",
                      borderColor: "var(--border-hairline)",
                    }}
                    value={aspectRatio}
                    onChange={(e) =>
                      setAspectRatio(e.target.value as PhotoAspectRatio)
                    }
                  >
                    {ASPECT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        比例：{opt.label}
                      </option>
                    ))}
                  </select>

                  {hasEdits ? (
                    <button
                      type="button"
                      className="wb-quiet-chip"
                      data-active={baseSource === "original" ? "true" : "false"}
                      onClick={() =>
                        setBaseSource((prev) =>
                          prev === "current" ? "original" : "current"
                        )
                      }
                    >
                      <RotateCcw size={11} />
                      {baseSource === "original" ? "基于原图" : "基于成图"}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Compact Version Strip (Shown Only When Edits Exist) */}
            {hasEdits ? (
              <div
                style={{
                  paddingBlockStart: "0.85rem",
                  borderBlockStart: "1px solid var(--border-hairline)",
                }}
              >
                <div className="wb-section-kicker" style={{ marginBlockEnd: "0.45rem" }}>
                  版本记录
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
                    <img src={activePhoto.originalUrl} alt="原图" />
                    <span>原图</span>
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
                      <img src={ed.resultUrl} alt={`第 ${idx + 1} 版`} />
                      <span title={ed.instruction}>v{idx + 1}</span>
                      <button
                        type="button"
                        className="wb-thumb-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteEdit(activePhoto.id, ed.id);
                        }}
                        aria-label={`删除第 ${idx + 1} 版`}
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
