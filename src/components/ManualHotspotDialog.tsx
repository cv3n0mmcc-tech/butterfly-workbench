"use client";

import React, { useId, useState } from "react";
import { ImagePlus, Sparkles, X } from "lucide-react";
import { NativeDialog } from "./NativeDialog";
import { apiRequest } from "@/lib/ui-helpers";
import type { HotspotItem } from "@/lib/types";

interface ManualHotspotDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (created: HotspotItem) => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

export function ManualHotspotDialog({
  open,
  onClose,
  onCreated,
  onMissingApiKey,
  onNotify,
}: ManualHotspotDialogProps) {
  const formId = useId();
  const [title, setTitle] = useState("");
  const [summaryOrContent, setSummaryOrContent] = useState("");
  const [originalUrl, setOriginalUrl] = useState("");
  const [sourcePlatform, setSourcePlatform] = useState("小红书跨界爆款");
  const [industryTag, setIndustryTag] = useState("");
  const [promotedProduct, setPromotedProduct] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const fd = new FormData();
      files.slice(0, 4).forEach((f) => fd.append("files", f));
      const res = await apiRequest<{ files: Array<{ url: string }> }>(
        "/api/uploads",
        {
          method: "POST",
          body: fd,
        }
      );
      setImageUrls((prev) => [...prev, ...res.files.map((x) => x.url)].slice(0, 4));
    } catch (err) {
      onNotify((err as Error).message || "上传截图失败");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !summaryOrContent.trim()) {
      onNotify("请填写该爆款案例的标题或内容文案");
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiRequest<HotspotItem>("/api/hotspots", {
        method: "POST",
        body: JSON.stringify({
          title,
          summaryOrContent,
          originalUrl,
          sourcePlatform,
          industryTag,
          promotedProduct,
          imageUrls,
        }),
      });
      onCreated(created);
      setTitle("");
      setSummaryOrContent("");
      setOriginalUrl("");
      setIndustryTag("");
      setPromotedProduct("");
      setImageUrls([]);
      onNotify("已完成该跨界案例的卖货逻辑拆解与蝴蝶标本迁移文案生成");
      onClose();
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onClose();
        onMissingApiKey();
      } else {
        onNotify(typed.message || "拆解失败");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title="手动录入跨行业爆款带货案例"
      maxWidth="620px"
      footer={
        <>
          <button type="button" className="wb-btn" onClick={onClose}>
            取消
          </button>
          <button
            type="submit"
            form={formId}
            className="wb-btn wb-btn-primary"
            disabled={submitting || uploading}
          >
            <Sparkles size={15} />
            {submitting ? "AI 深度拆解中..." : "立即按问题库拆解并出文案"}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit}>
        <p className="wb-hint" style={{ marginBlockEnd: "0.9rem" }}>
          刷到小红书、抖音或 B 站上卖得特别好的跨行业产品视频/笔记？把它的标题、口播文案或截图粘进来，AI 立刻按您的问题库拆透它的卖货逻辑并迁移成蝴蝶标本文案。
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
          <div className="wb-field">
            <label htmlFor="manual-hs-platform" className="wb-label">
              来源平台
            </label>
            <input
              id="manual-hs-platform"
              type="text"
              className="wb-input"
              value={sourcePlatform}
              onChange={(e) => setSourcePlatform(e.target.value)}
              placeholder="如：小红书爆款视频 / 抖音好物"
            />
          </div>
          <div className="wb-field">
            <label htmlFor="manual-hs-product" className="wb-label">
              对方推销的产品（选填，AI 也会自动识别）
            </label>
            <input
              id="manual-hs-product"
              type="text"
              className="wb-input"
              value={promotedProduct}
              onChange={(e) => setPromotedProduct(e.target.value)}
              placeholder="如：手作玻璃香薰灯 / 永生花礼盒"
            />
          </div>
        </div>

        <div className="wb-field">
          <label htmlFor="manual-hs-title" className="wb-label">
            原视频 / 笔记标题
          </label>
          <input
            id="manual-hs-title"
            type="text"
            className="wb-input"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="粘贴原爆款标题..."
          />
        </div>

        <div className="wb-field">
          <label htmlFor="manual-hs-content" className="wb-label">
            正文文案 / 视频画面与口播描述
          </label>
          <textarea
            id="manual-hs-content"
            rows={5}
            className="wb-textarea"
            required
            value={summaryOrContent}
            onChange={(e) => setSummaryOrContent(e.target.value)}
            placeholder="粘贴原帖文案、字幕或简述它的前3秒画面与卖货节奏..."
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
          <div className="wb-field">
            <label htmlFor="manual-hs-industry" className="wb-label">
              所属行业标签（选填）
            </label>
            <input
              id="manual-hs-industry"
              type="text"
              className="wb-input"
              value={industryTag}
              onChange={(e) => setIndustryTag(e.target.value)}
              placeholder="如：家居器物 / 珠宝配饰"
            />
          </div>
          <div className="wb-field">
            <label htmlFor="manual-hs-url" className="wb-label">
              原帖参考链接（选填）
            </label>
            <input
              id="manual-hs-url"
              type="url"
              className="wb-input"
              value={originalUrl}
              onChange={(e) => setOriginalUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>

        <div className="wb-field" style={{ marginBlockEnd: 0 }}>
          <span className="wb-label">附加参考截图（选填，最多 4 张）</span>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
            <label
              htmlFor="manual-hs-upload"
              className="wb-btn wb-btn-sm"
              style={{ cursor: "pointer" }}
            >
              <ImagePlus size={14} />
              {uploading ? "上传中..." : "上传截图辅助拆解"}
            </label>
            <input
              id="manual-hs-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="visually-hidden"
              onChange={handleFileChange}
            />
            {imageUrls.map((url) => (
              <span key={url} className="wb-pill">
                已附图
                <button
                  type="button"
                  onClick={() =>
                    setImageUrls((prev) => prev.filter((u) => u !== url))
                  }
                  style={{ border: "none", background: "transparent", cursor: "pointer" }}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        </div>
      </form>
    </NativeDialog>
  );
}
