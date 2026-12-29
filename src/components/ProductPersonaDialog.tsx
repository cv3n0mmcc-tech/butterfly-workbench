"use client";

import React, { useEffect, useState } from "react";
import { Plus, Save, Star, Trash2 } from "lucide-react";
import { NativeDialog } from "./NativeDialog";
import { apiRequest } from "@/lib/ui-helpers";
import type { ProductProfile, PublicAppSettings } from "@/lib/types";

interface ProductPersonaDialogProps {
  open: boolean;
  onClose: () => void;
  products: ProductProfile[];
  settings: PublicAppSettings;
  onProductsChanged: (next: ProductProfile[]) => void;
  onSettingsChanged: (next: PublicAppSettings) => void;
  onNotify: (msg: string) => void;
}

export function ProductPersonaDialog({
  open,
  onClose,
  products,
  settings,
  onProductsChanged,
  onSettingsChanged,
  onNotify,
}: ProductPersonaDialogProps) {
  const [persona, setPersona] = useState(settings.accountPersona);
  const [savingPersona, setSavingPersona] = useState(false);

  const [name, setName] = useState("");
  const [categoryTag, setCategoryTag] = useState("家居美学 / 礼赠");
  const [priceRange, setPriceRange] = useState("198-328元");
  const [coreSellingPoints, setCoreSellingPoints] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [complianceNote, setComplianceNote] = useState(
    "正规人工繁育非保护物种，合法合规流通"
  );
  const [addingProduct, setAddingProduct] = useState(false);

  useEffect(() => {
    if (open) {
      setPersona(settings.accountPersona);
    }
  }, [open, settings.accountPersona]);

  const handleSavePersona = async () => {
    setSavingPersona(true);
    try {
      const updated = await apiRequest<PublicAppSettings>("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ accountPersona: persona }),
      });
      onSettingsChanged(updated);
      onNotify("账号人设与行文口吻已保存");
    } catch (err) {
      onNotify((err as Error).message || "保存人设失败");
    } finally {
      setSavingPersona(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setAddingProduct(true);
    try {
      await apiRequest<ProductProfile>("/api/products", {
        method: "POST",
        body: JSON.stringify({
          name,
          categoryTag,
          priceRange,
          coreSellingPoints,
          targetAudience,
          complianceNote,
          isDefault: products.length === 0,
        }),
      });
      const latest = await apiRequest<ProductProfile[]>("/api/products");
      onProductsChanged(latest);
      setName("");
      setCoreSellingPoints("");
      setTargetAudience("");
      onNotify("已新增蝴蝶标本商品档案");
    } catch (err) {
      onNotify((err as Error).message || "新增商品失败");
    } finally {
      setAddingProduct(false);
    }
  };

  const handleSetDefault = async (id: number) => {
    try {
      await apiRequest(`/api/products/${id}`, {
        method: "PUT",
        body: JSON.stringify({ isDefault: true }),
      });
      const latest = await apiRequest<ProductProfile[]>("/api/products");
      onProductsChanged(latest);
      onNotify("已设为主推默认标本商品");
    } catch (err) {
      onNotify((err as Error).message || "设置默认商品失败");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/products/${id}`, { method: "DELETE" });
      const latest = await apiRequest<ProductProfile[]>("/api/products");
      onProductsChanged(latest);
      onNotify("已移除商品档案");
    } catch (err) {
      onNotify((err as Error).message || "删除失败");
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title="蝴蝶标本商品档案 & 账号人设库"
      maxWidth="720px"
      footer={
        <button type="button" className="wb-btn wb-btn-primary" onClick={onClose}>
          完成
        </button>
      }
    >
      {/* Account Persona */}
      <div className="wb-card-subtle" style={{ marginBlockEnd: "1.25rem" }}>
        <div className="wb-field" style={{ marginBlockEnd: "0.55rem" }}>
          <label htmlFor="account-persona-textarea" className="wb-label">
            <span>小红书账号全局人设与文风口吻（三大模块共享）</span>
          </label>
          <textarea
            id="account-persona-textarea"
            rows={3}
            className="wb-textarea"
            value={persona}
            onChange={(e) => setPersona(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="wb-btn wb-btn-sm wb-btn-primary"
            disabled={savingPersona}
            onClick={handleSavePersona}
          >
            <Save size={14} />
            {savingPersona ? "保存中..." : "保存账号人设"}
          </button>
        </div>
      </div>

      {/* Existing Products */}
      <div className="wb-label" style={{ marginBlockEnd: "0.5rem" }}>
        <span>已配置的蝴蝶标本商品（{products.length} 款）</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", marginBlockEnd: "1.25rem" }}>
        {products.map((p) => (
          <div
            key={p.id}
            className="wb-card-subtle"
            style={{ backgroundColor: "var(--bg-surface)" }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.5rem",
                marginBlockEnd: "0.3rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                <strong style={{ fontSize: "0.92rem" }}>{p.name}</strong>
                <span className="wb-pill">{p.categoryTag}</span>
                <span className="wb-pill wb-pill-amber">{p.priceRange}</span>
                {p.isDefault ? (
                  <span className="wb-pill wb-pill-forest">主推默认款</span>
                ) : null}
              </div>
              <div style={{ display: "flex", gap: "0.25rem" }}>
                {!p.isDefault ? (
                  <button
                    type="button"
                    className="wb-btn wb-btn-ghost wb-btn-sm"
                    onClick={() => handleSetDefault(p.id)}
                  >
                    <Star size={13} />
                    设为默认
                  </button>
                ) : null}
                <button
                  type="button"
                  className="wb-btn wb-btn-ghost wb-btn-sm"
                  style={{ color: "var(--danger-coral)" }}
                  onClick={() => handleDelete(p.id)}
                  aria-label="删除商品"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div className="wb-hint">卖点：{p.coreSellingPoints}</div>
            <div className="wb-hint">人群：{p.targetAudience} · 合规：{p.complianceNote}</div>
          </div>
        ))}
      </div>

      {/* Add new Butterfly Specimen SKU */}
      <form onSubmit={handleAddProduct} className="wb-card-subtle">
        <div className="wb-label" style={{ marginBlockEnd: "0.6rem" }}>
          新增蝴蝶标本款式档案
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 0.8fr", gap: "0.6rem" }}>
          <div className="wb-field">
            <label htmlFor="prod-name" className="wb-label">
              商品名称
            </label>
            <input
              id="prod-name"
              type="text"
              required
              className="wb-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如：绿鸟翼凤蝶黑胡桃木框"
            />
          </div>
          <div className="wb-field">
            <label htmlFor="prod-cat" className="wb-label">
              场景定位
            </label>
            <input
              id="prod-cat"
              type="text"
              className="wb-input"
              value={categoryTag}
              onChange={(e) => setCategoryTag(e.target.value)}
            />
          </div>
          <div className="wb-field">
            <label htmlFor="prod-price" className="wb-label">
              价格区间
            </label>
            <input
              id="prod-price"
              type="text"
              className="wb-input"
              value={priceRange}
              onChange={(e) => setPriceRange(e.target.value)}
            />
          </div>
        </div>
        <div className="wb-field">
          <label htmlFor="prod-points" className="wb-label">
            核心卖点（工艺、光泽、包装、仪式感细节）
          </label>
          <input
            id="prod-points"
            type="text"
            required
            className="wb-input"
            value={coreSellingPoints}
            onChange={(e) => setCoreSellingPoints(e.target.value)}
            placeholder="如：双面高透防UV玻璃、丝绒礼盒、附物种科普卡..."
          />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
          <div className="wb-field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="prod-audience" className="wb-label">
              目标人群
            </label>
            <input
              id="prod-audience"
              type="text"
              className="wb-input"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder="如：乔迁送礼、书桌软装控"
            />
          </div>
          <div className="wb-field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="prod-compliance" className="wb-label">
              合规来源标注
            </label>
            <input
              id="prod-compliance"
              type="text"
              className="wb-input"
              value={complianceNote}
              onChange={(e) => setComplianceNote(e.target.value)}
            />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBlockStart: "0.75rem" }}>
          <button
            type="submit"
            className="wb-btn wb-btn-primary wb-btn-sm"
            disabled={addingProduct}
          >
            <Plus size={14} />
            {addingProduct ? "添加中..." : "添加进商品库"}
          </button>
        </div>
      </form>
    </NativeDialog>
  );
}
