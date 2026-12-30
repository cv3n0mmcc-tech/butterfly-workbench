"use client";

import React, { useEffect, useId, useState } from "react";
import { CheckCircle2, Eye, EyeOff, PlugZap, Save } from "lucide-react";
import { NativeDialog } from "./NativeDialog";
import { apiRequest } from "@/lib/ui-helpers";
import type { AIProviderType, PublicAppSettings } from "@/lib/types";

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  settings: PublicAppSettings;
  highlightMissingKey?: boolean;
  onUpdated: (next: PublicAppSettings) => void;
  onNotify: (msg: string) => void;
}

const GEMINI_MODEL_PRESETS = [
  { id: "gemini-helium", label: "gemini-helium（默认推荐 · 极速多模态与文案）" },
  { id: "gemini-4-neon", label: "gemini-4-neon（高阶推理与深度拆解）" },
  { id: "gemini-4-carbon", label: "gemini-4-carbon（旗舰复杂多模态推理）" },
  { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite（轻量低成本批量处理）" },
];

const GEMINI_IMAGE_MODEL_PRESETS = [
  {
    id: "gemini-nano-banana-2.1",
    label: "gemini-nano-banana-2.1（默认推荐 · 高效实拍修图与多轮调整）",
  },
  {
    id: "gemini-nano-banana-3",
    label: "gemini-nano-banana-3（Nano Banana 3 · 付费层高精度修图）",
  },
  {
    id: "gemini-3-pro-image",
    label: "gemini-3-pro-image（Nano Banana Pro · 复杂构图与高保真文字）",
  },
  {
    id: "gemini-3.1-flash-lite-image",
    label: "gemini-3.1-flash-lite-image（极速轻量调图）",
  },
];

const OPENAI_PROVIDER_PRESETS = [
  {
    label: "OpenAI 官方",
    baseUrl: "https://api.openai.com/v1",
    visionModel: "gpt-4o",
    textModel: "gpt-4o",
    imageModel: "gpt-image-1",
  },
  {
    label: "通义千问 (DashScope)",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    visionModel: "qwen-vl-max",
    textModel: "qwen-max",
    imageModel: "gpt-image-1",
  },
  {
    label: "DeepSeek (纯文本 + 需配视觉模型)",
    baseUrl: "https://api.deepseek.com/v1",
    visionModel: "deepseek-chat",
    textModel: "deepseek-chat",
    imageModel: "gpt-image-1",
  },
];

export function SettingsDialog({
  open,
  onClose,
  settings,
  highlightMissingKey,
  onUpdated,
  onNotify,
}: SettingsDialogProps) {
  const formId = useId();
  const [aiProvider, setAiProvider] = useState<AIProviderType>(settings.aiProvider);
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKeyMasked);
  const [geminiVisionModel, setGeminiVisionModel] = useState(settings.geminiVisionModel);
  const [geminiTextModel, setGeminiTextModel] = useState(settings.geminiTextModel);
  const [geminiImageModel, setGeminiImageModel] = useState(settings.geminiImageModel);
  const [geminiBaseUrl, setGeminiBaseUrl] = useState(settings.geminiBaseUrl);

  const [openaiBaseUrl, setOpenaiBaseUrl] = useState(settings.openaiBaseUrl);
  const [openaiApiKey, setOpenaiApiKey] = useState(settings.openaiApiKeyMasked);
  const [openaiVisionModel, setOpenaiVisionModel] = useState(settings.openaiVisionModel);
  const [openaiTextModel, setOpenaiTextModel] = useState(settings.openaiTextModel);
  const [openaiImageModel, setOpenaiImageModel] = useState(settings.openaiImageModel);

  const [dailyHotspotLimit, setDailyHotspotLimit] = useState(settings.dailyHotspotLimit);
  const [dailyScheduleTime, setDailyScheduleTime] = useState(settings.dailyScheduleTime);

  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testStatus, setTestStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setAiProvider(settings.aiProvider);
      setGeminiApiKey(settings.geminiApiKeyMasked);
      setGeminiVisionModel(settings.geminiVisionModel);
      setGeminiTextModel(settings.geminiTextModel);
      setGeminiImageModel(settings.geminiImageModel);
      setGeminiBaseUrl(settings.geminiBaseUrl);
      setOpenaiBaseUrl(settings.openaiBaseUrl);
      setOpenaiApiKey(settings.openaiApiKeyMasked);
      setOpenaiVisionModel(settings.openaiVisionModel);
      setOpenaiTextModel(settings.openaiTextModel);
      setOpenaiImageModel(settings.openaiImageModel);
      setDailyHotspotLimit(settings.dailyHotspotLimit);
      setDailyScheduleTime(settings.dailyScheduleTime);
      setTestStatus(null);
      setShowKey(false);
    }
  }, [open, settings]);

  const buildPayload = () => ({
    aiProvider,
    geminiApiKey,
    geminiVisionModel,
    geminiTextModel,
    geminiImageModel,
    geminiBaseUrl,
    openaiBaseUrl,
    openaiApiKey,
    openaiVisionModel,
    openaiTextModel,
    openaiImageModel,
    dailyHotspotLimit,
    dailyScheduleTime,
  });

  const handleTest = async () => {
    setTesting(true);
    setTestStatus(null);
    try {
      const res = await apiRequest<{ ok: boolean; model: string; reply: string }>(
        "/api/settings/test",
        {
          method: "POST",
          body: JSON.stringify(buildPayload()),
        }
      );
      setTestStatus({
        ok: true,
        message: `连接成功（${res.model}）：${res.reply}`,
      });
    } catch (err) {
      setTestStatus({
        ok: false,
        message: (err as Error).message || "连接测试失败，请检查密钥或模型名",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiRequest<PublicAppSettings>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(buildPayload()),
      });
      onUpdated(updated);
      onNotify("AI 接口、修图模型与每日抓取设置已保存");
      onClose();
    } catch (err) {
      onNotify((err as Error).message || "保存设置失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title="AI 模型接口与自动化设置"
      maxWidth="680px"
      footer={
        <>
          <button
            type="button"
            className="wb-btn"
            disabled={testing || saving}
            onClick={handleTest}
          >
            <PlugZap size={15} />
            {testing ? "正在测试连接..." : "测试 AI 连通性"}
          </button>
          <button
            type="submit"
            form={formId}
            className="wb-btn wb-btn-primary"
            disabled={saving}
          >
            <Save size={15} />
            {saving ? "保存中..." : "保存配置"}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSave}>
        {highlightMissingKey ? (
          <div
            className="wb-card-subtle"
            style={{
              backgroundColor: "var(--accent-amber-soft)",
              borderColor: "#edd5b8",
              marginBlockEnd: "1rem",
              fontSize: "0.85rem",
            }}
          >
            <strong>请先配置 AI API Key：</strong>
            填写下方 Gemini API Key（默认，同时支持识图仿写、AI 调图与文案创作）或任意 OpenAI 兼容接口密钥并保存即可启用全部 AI 功能。密钥仅保存在本地数据库中。
          </div>
        ) : null}

        <fieldset
          style={{
            border: "1px solid var(--border-hairline)",
            borderRadius: "var(--radius-sm)",
            padding: "0.85rem 1rem",
            marginBlockEnd: "1.1rem",
          }}
        >
          <legend style={{ fontSize: "0.825rem", fontWeight: 600, paddingInline: "0.35rem" }}>
            选择 AI 接口协议
          </legend>
          <div style={{ display: "flex", gap: "1.25rem", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
              <input
                type="radio"
                id="provider-gemini"
                name="aiProvider"
                value="gemini"
                checked={aiProvider === "gemini"}
                onChange={() => setAiProvider("gemini")}
              />
              <label htmlFor="provider-gemini" style={{ fontSize: "0.88rem", fontWeight: 500 }}>
                Google Gemini（默认推荐 · 原生识图 + Nano Banana 修图）
              </label>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
              <input
                type="radio"
                id="provider-openai"
                name="aiProvider"
                value="openai_compatible"
                checked={aiProvider === "openai_compatible"}
                onChange={() => setAiProvider("openai_compatible")}
              />
              <label htmlFor="provider-openai" style={{ fontSize: "0.88rem", fontWeight: 500 }}>
                OpenAI 兼容自定义 API（GPT / 通义千问 / DeepSeek 等）
              </label>
            </div>
          </div>
        </fieldset>

        {aiProvider === "gemini" ? (
          <div>
            <div className="wb-field">
              <label htmlFor="gemini-api-key" className="wb-label">
                <span>
                  Gemini API Key{" "}
                  {settings.hasEnvGeminiKey ? (
                    <span className="wb-pill wb-pill-forest">已检测到环境变量默认密钥</span>
                  ) : null}
                </span>
                <button
                  type="button"
                  className="wb-btn wb-btn-ghost wb-btn-sm"
                  aria-pressed={showKey}
                  onClick={() => setShowKey((v) => !v)}
                >
                  {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                  {showKey ? "隐藏" : "显示"}
                </button>
              </label>
              <input
                id="gemini-api-key"
                name="geminiApiKey"
                type={showKey ? "text" : "password"}
                className="wb-input"
                autoComplete="off"
                spellCheck={false}
                value={geminiApiKey}
                onFocus={() => {
                  if (geminiApiKey.includes("••••")) setGeminiApiKey("");
                }}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder={
                  settings.hasGeminiKey
                    ? "已保存密钥（不修改请保持原样，重新输入可覆盖）"
                    : "粘贴您的 AIza... Gemini API Key"
                }
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem" }}>
              <div className="wb-field">
                <label htmlFor="gemini-vision-model" className="wb-label">
                  <span>多模态识图模型（截图勾子拆解）</span>
                </label>
                <input
                  id="gemini-vision-model"
                  name="geminiVisionModel"
                  list="gemini-model-presets"
                  className="wb-input"
                  value={geminiVisionModel}
                  onChange={(e) => setGeminiVisionModel(e.target.value)}
                />
              </div>
              <div className="wb-field">
                <label htmlFor="gemini-text-model" className="wb-label">
                  <span>文本拆解与对话模型</span>
                </label>
                <input
                  id="gemini-text-model"
                  name="geminiTextModel"
                  list="gemini-model-presets"
                  className="wb-input"
                  value={geminiTextModel}
                  onChange={(e) => setGeminiTextModel(e.target.value)}
                />
              </div>
            </div>

            <div className="wb-field">
              <label htmlFor="gemini-image-model" className="wb-label">
                <span>AI 帖子配图修图模型（Nano Banana 系列）</span>
              </label>
              <input
                id="gemini-image-model"
                name="geminiImageModel"
                list="gemini-image-model-presets"
                className="wb-input"
                value={geminiImageModel}
                onChange={(e) => setGeminiImageModel(e.target.value)}
              />
            </div>

            <datalist id="gemini-model-presets">
              {GEMINI_MODEL_PRESETS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </datalist>
            <datalist id="gemini-image-model-presets">
              {GEMINI_IMAGE_MODEL_PRESETS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </datalist>

            <div className="wb-field">
              <label htmlFor="gemini-base-url" className="wb-label">
                <span>自定义代理 Base URL（选填，留空使用 Google 官方网关）</span>
              </label>
              <input
                id="gemini-base-url"
                name="geminiBaseUrl"
                type="url"
                className="wb-input"
                autoComplete="off"
                spellCheck={false}
                value={geminiBaseUrl}
                onChange={(e) => setGeminiBaseUrl(e.target.value)}
                placeholder="默认留空即可"
              />
            </div>
          </div>
        ) : (
          <div>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBlockEnd: "0.85rem" }}>
              <span className="wb-hint" style={{ alignSelf: "center" }}>
                快捷填入常用服务商模板：
              </span>
              {OPENAI_PROVIDER_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="wb-btn wb-btn-sm"
                  onClick={() => {
                    setOpenaiBaseUrl(preset.baseUrl);
                    setOpenaiVisionModel(preset.visionModel);
                    setOpenaiTextModel(preset.textModel);
                    setOpenaiImageModel(preset.imageModel);
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="wb-field">
              <label htmlFor="openai-base-url" className="wb-label">
                <span>API Base URL（不含 /chat/completions 后缀）</span>
              </label>
              <input
                id="openai-base-url"
                name="openaiBaseUrl"
                type="url"
                className="wb-input"
                required
                autoComplete="off"
                spellCheck={false}
                value={openaiBaseUrl}
                onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
              />
            </div>

            <div className="wb-field">
              <label htmlFor="openai-api-key" className="wb-label">
                <span>API Key</span>
                <button
                  type="button"
                  className="wb-btn wb-btn-ghost wb-btn-sm"
                  aria-pressed={showKey}
                  onClick={() => setShowKey((v) => !v)}
                >
                  {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                  {showKey ? "隐藏" : "显示"}
                </button>
              </label>
              <input
                id="openai-api-key"
                name="openaiApiKey"
                type={showKey ? "text" : "password"}
                className="wb-input"
                autoComplete="off"
                spellCheck={false}
                value={openaiApiKey}
                onFocus={() => {
                  if (openaiApiKey.includes("••••")) setOpenaiApiKey("");
                }}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder="粘贴 sk-... 密钥"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.75rem" }}>
              <div className="wb-field">
                <label htmlFor="openai-vision-model" className="wb-label">
                  <span>多模态识图模型</span>
                </label>
                <input
                  id="openai-vision-model"
                  name="openaiVisionModel"
                  type="text"
                  className="wb-input"
                  value={openaiVisionModel}
                  onChange={(e) => setOpenaiVisionModel(e.target.value)}
                  placeholder="gpt-4o"
                />
              </div>
              <div className="wb-field">
                <label htmlFor="openai-text-model" className="wb-label">
                  <span>文本拆解与对话模型</span>
                </label>
                <input
                  id="openai-text-model"
                  name="openaiTextModel"
                  type="text"
                  className="wb-input"
                  value={openaiTextModel}
                  onChange={(e) => setOpenaiTextModel(e.target.value)}
                  placeholder="gpt-4o"
                />
              </div>
              <div className="wb-field">
                <label htmlFor="openai-image-model" className="wb-label">
                  <span>修图模型（/images/edits）</span>
                </label>
                <input
                  id="openai-image-model"
                  name="openaiImageModel"
                  type="text"
                  className="wb-input"
                  value={openaiImageModel}
                  onChange={(e) => setOpenaiImageModel(e.target.value)}
                  placeholder="gpt-image-1"
                />
              </div>
            </div>
          </div>
        )}

        <div
          style={{
            borderBlockStart: "1px solid var(--border-hairline)",
            paddingBlockStart: "1rem",
            marginBlockStart: "0.4rem",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "0.85rem",
          }}
        >
          <div className="wb-field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="daily-hotspot-limit" className="wb-label">
              <span>每日规定获取跨界热点条数（1–20）</span>
            </label>
            <input
              id="daily-hotspot-limit"
              name="dailyHotspotLimit"
              type="number"
              min={1}
              max={20}
              className="wb-input"
              value={dailyHotspotLimit}
              onChange={(e) => setDailyHotspotLimit(Number(e.target.value) || 5)}
            />
          </div>
          <div className="wb-field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="daily-schedule-time" className="wb-label">
              <span>每日后台定时拉取时间</span>
            </label>
            <input
              id="daily-schedule-time"
              name="dailyScheduleTime"
              type="time"
              className="wb-input"
              value={dailyScheduleTime}
              onChange={(e) => setDailyScheduleTime(e.target.value)}
            />
          </div>
        </div>

        {testStatus ? (
          <div
            role="status"
            className="wb-card-subtle"
            style={{
              marginBlockStart: "1rem",
              backgroundColor: testStatus.ok
                ? "var(--accent-forest-soft)"
                : "var(--danger-soft)",
              color: testStatus.ok
                ? "var(--accent-forest)"
                : "var(--danger-coral)",
              display: "flex",
              alignItems: "center",
              gap: "0.45rem",
              fontSize: "0.84rem",
            }}
          >
            {testStatus.ok ? <CheckCircle2 size={16} /> : null}
            <span>{testStatus.message}</span>
          </div>
        ) : null}
      </form>
    </NativeDialog>
  );
}
