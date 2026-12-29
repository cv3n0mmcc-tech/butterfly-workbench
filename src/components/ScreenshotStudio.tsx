"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { ImagePlus, Sparkles, UploadCloud, X } from "lucide-react";
import { type EditablePostValue, PostEditor } from "./PostEditor";
import { apiRequest } from "@/lib/ui-helpers";
import type { DraftPost, ProductProfile } from "@/lib/types";

interface ScreenshotStudioProps {
  products: ProductProfile[];
  onDraftSaved: (draft: DraftPost) => void;
  onOpenProducts: () => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

const DIRECTION_CHIPS = [
  "主打书房/办公桌光影软装氛围",
  "主打闺蜜/恋人小众高级感生日礼物",
  "主打物理结构色博物学科普种草",
  "主打乔迁新居玄关装饰不撞款",
];

export function ScreenshotStudio({
  products,
  onDraftSaved,
  onOpenProducts,
  onMissingApiKey,
  onNotify,
}: ScreenshotStudioProps) {
  const fileInputId = useId();
  const productSelectId = useId();
  const directionInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const defaultProduct =
    products.find((p) => p.isDefault) || products[0] || null;

  const [selectedProductId, setSelectedProductId] = useState<number | null>(
    defaultProduct?.id ?? null
  );
  const [imageUrls, setImageUrls] = useState<string[]>([
    "/images/sample-xhs-card.jpg",
  ]);
  const [directionNote, setDirectionNote] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  const [referenceAnalysis, setReferenceAnalysis] = useState(
    "示范参考结构：暖光木质书桌实景封面 + 对比鲜花易逝突出蝴蝶标本长久陪伴价值 + 物理结构色冷知识提升审美溢价。"
  );
  const [post, setPost] = useState<EditablePostValue>({
    title: "把一整片雨林的晨光，装进书桌一角🦋",
    altTitles: [
      "花两百多买一幅“会随光变色”的自然标本？放书房被夸爆了",
      "送礼不想再撞款香薰鲜花？这只胡桃木蓝闪蝶太惊艳",
      "书房软装最后一块拼图：阳光落下来时它在发光",
    ],
    body: "周末整理书桌，把新装裱好的大蓝闪蝶胡桃木框摆在了窗边。\n\n百叶窗的光落下来那一刻，原本深邃的翅面突然泛起一层金属钴蓝色的微光——它不是印出来的颜料，而是亿万年演化出的天然物理结构色，稍微侧一点头，整片蓝色就像海面一样流动起来✨\n\n北美黑胡桃木深框做了防尘防紫外线玻璃密封，下方镶着拉丁学名黄铜铭牌。不管是摆在自己阅读角发呆欣赏，还是当生日纪念日礼物送给重要的人，都是一份不会凋谢的自然心意。\n\n🦋 温馨说明：标本源自正规人工繁育农场，非国家保护野生动物，安心收藏自然造物之美。",
    tags: ["蝴蝶标本", "大蓝闪蝶", "书房软装", "小众高级感礼物", "桌面改造"],
    coverSuggestion: "清晨自然侧逆光45°拍摄胡桃木框与尤加利叶同框，突出蝶翼金属折射",
  });

  useEffect(() => {
    if (!selectedProductId && defaultProduct) {
      setSelectedProductId(defaultProduct.id);
    }
  }, [defaultProduct, selectedProductId]);

  const activeProduct =
    products.find((p) => p.id === selectedProductId) || defaultProduct;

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
        onNotify(`已载入 ${res.files.length} 张小红书参考截图`);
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

  const handleGenerate = async () => {
    if (imageUrls.length === 0) {
      onNotify("请先上传或粘贴至少 1 张小红书参考帖截图");
      return;
    }
    setGenerating(true);
    try {
      const res = await apiRequest<{
        generation: {
          referenceAnalysis: string;
          titles: string[];
          body: string;
          tags: string[];
          coverSuggestion: string;
        };
      }>("/api/screenshot/generate", {
        method: "POST",
        body: JSON.stringify({
          imageUrls,
          productId: selectedProductId,
          directionNote,
          autoSaveDraft: false,
        }),
      });

      const gen = res.generation;
      setReferenceAnalysis(gen.referenceAnalysis);
      setPost({
        title: gen.titles[0] || "蝴蝶标本种草笔记",
        altTitles: gen.titles.slice(1),
        body: gen.body,
        tags: gen.tags,
        coverSuggestion: gen.coverSuggestion,
      });
      onNotify("已完成原帖结构拆解并生成蝴蝶标本推销文案");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "AI 识图生成失败");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveToDrafts = async () => {
    setSavingDraft(true);
    try {
      const saved = await apiRequest<DraftPost>("/api/drafts", {
        method: "POST",
        body: JSON.stringify({
          sourceModule: "screenshot",
          productId: selectedProductId,
          selectedTitle: post.title,
          alternativeTitles: post.altTitles,
          body: post.body,
          tags: post.tags,
          coverSuggestion: post.coverSuggestion || "",
          referenceImages: imageUrls,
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

  return (
    <div className="wb-split-studio">
      {/* Left Column: Reference Screenshot Upload & Product Selection */}
      <section
        className="wb-card"
        aria-label="参考截图与商品配置"
        style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
      >
        <div>
          <h2 style={{ fontSize: "1rem", fontWeight: 600, marginBlockEnd: "0.2rem" }}>
            1. 上传小红书参考帖截图
          </h2>
          <p className="wb-hint">
            支持拖拽、点击上传或直接按 <code>Ctrl+V</code> 粘贴截图（最多 6 张，可同时传入封面 + 内页正文图）。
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
            {uploading ? "正在上传截图..." : "点击选择或拖拽小红书截图到这里"}
          </div>
          <div className="wb-hint">支持 PNG / JPG / WebP（单张 ≤ 10MB）</div>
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
              <span className="wb-hint">已选参考图（{imageUrls.length}/6）</span>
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
            <div className="wb-label">
              <label htmlFor={productSelectId}>2. 选择本次推销的蝴蝶标本款式</label>
              <button
                type="button"
                className="wb-btn wb-btn-ghost wb-btn-sm"
                onClick={onOpenProducts}
              >
                管理商品库
              </button>
            </div>
            <select
              id={productSelectId}
              className="wb-select"
              value={selectedProductId ?? ""}
              onChange={(e) =>
                setSelectedProductId(e.target.value ? Number(e.target.value) : null)
              }
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}（{p.priceRange}）
                </option>
              ))}
            </select>
            {activeProduct ? (
              <div className="wb-hint" style={{ marginBlockStart: "0.2rem" }}>
                卖点摘要：{activeProduct.coreSellingPoints.slice(0, 58)}...
              </div>
            ) : null}
          </div>

          <div className="wb-field" style={{ marginBlockEnd: "0.75rem" }}>
            <label htmlFor={directionInputId} className="wb-label">
              <span>3. 本篇推销切入方向（选填）</span>
            </label>
            <input
              id={directionInputId}
              type="text"
              className="wb-input"
              value={directionNote}
              onChange={(e) => setDirectionNote(e.target.value)}
              placeholder="例如：主打七夕送男友书房桌面礼物，突出不凋谢..."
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

          <button
            type="button"
            id="btn-generate-from-screenshot"
            className="wb-btn wb-btn-primary"
            style={{ width: "100%", paddingBlock: "0.72rem" }}
            disabled={generating || uploading}
            onClick={handleGenerate}
          >
            <Sparkles size={16} />
            {generating
              ? "AI 正在识图拆解并撰写文案..."
              : "AI 拆解截图并生成蝴蝶标本文案"}
          </button>
        </div>
      </section>

      {/* Right Column: Online Refinement & Mobile Preview */}
      <section aria-label="在线文案精修与预览">
        <PostEditor
          value={post}
          onChange={setPost}
          productId={selectedProductId}
          complianceNote={activeProduct?.complianceNote}
          previewImage={imageUrls[0]}
          referenceAnalysis={referenceAnalysis}
          onSaveDraft={handleSaveToDrafts}
          saving={savingDraft}
          onMissingApiKey={onMissingApiKey}
          onNotify={onNotify}
        />
      </section>
    </div>
  );
}
