"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { Bot, RotateCcw, Save } from "lucide-react";
import { NativeDialog } from "./NativeDialog";
import { apiRequest } from "@/lib/ui-helpers";
import type { AgentDefinition, PublicAppSettings } from "@/lib/types";

interface AgentDefinitionDialogProps {
  open: boolean;
  onClose: () => void;
  settings: PublicAppSettings;
  onSettingsChanged: (next: PublicAppSettings) => void;
  onNotify: (msg: string) => void;
}

export function AgentDefinitionDialog({
  open,
  onClose,
  settings,
  onSettingsChanged,
  onNotify,
}: AgentDefinitionDialogProps) {
  const formId = useId();
  const [draft, setDraft] = useState<AgentDefinition>(settings.agentDefinition);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(settings.agentDefinition);
    }
  }, [open, settings.agentDefinition]);

  const compiledPreview = useMemo(() => {
    return [
      `【Agent 身份】${draft.name}`,
      `【核心定义与定位】${draft.roleDefinition}`,
      `【受众画像与文风口吻】${draft.audienceAndTone}`,
      `【蝴蝶标本内容创作原则】\n${draft.creationRules}`,
      `【类目合规底线】${draft.complianceGuardrails}`,
      draft.customInstructions.trim()
        ? `【主理人补充指令】${draft.customInstructions.trim()}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }, [draft]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ settings: PublicAppSettings }>("/api/agent", {
        method: "PUT",
        body: JSON.stringify({ agentDefinition: draft }),
      });
      onSettingsChanged(res.settings);
      onNotify("蝴蝶标本内容创作 Agent 定义已更新并生效");
      onClose();
    } catch (err) {
      onNotify((err as Error).message || "保存 Agent 定义失败");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await apiRequest<{ settings: PublicAppSettings }>("/api/agent", {
        method: "PUT",
        body: JSON.stringify({ reset: true }),
      });
      onSettingsChanged(res.settings);
      setDraft(res.settings.agentDefinition);
      onNotify("已恢复默认「蝴蝶标本内容创作 Agent」定义");
    } catch (err) {
      onNotify((err as Error).message || "恢复默认定义失败");
    } finally {
      setResetting(false);
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title="蝴蝶标本内容创作 Agent 定义"
      maxWidth="720px"
      footer={
        <>
          <button
            type="button"
            className="wb-btn wb-btn-ghost"
            disabled={saving || resetting}
            onClick={handleReset}
          >
            <RotateCcw size={14} />
            {resetting ? "恢复中..." : "恢复默认定义"}
          </button>
          <button
            type="submit"
            form={formId}
            className="wb-btn wb-btn-primary"
            disabled={saving || resetting}
          >
            <Save size={15} />
            {saving ? "保存中..." : "保存并全局生效"}
          </button>
        </>
      }
    >
      <div
        className="wb-card-subtle"
        style={{
          marginBlockEnd: "1rem",
          backgroundColor: "var(--accent-forest-soft)",
          borderColor: "#cfe0da",
          display: "flex",
          gap: "0.65rem",
          alignItems: "flex-start",
          fontSize: "0.84rem",
          color: "var(--accent-forest)",
        }}
      >
        <Bot size={18} style={{ flexShrink: 0, marginTop: "2px" }} />
        <div>
          <strong>全局内容创作大脑：</strong>
          这里的 Agent 定义会自动注入到「截图勾子仿写」「帖子配图调整」「卖货逻辑日报」与「灵感共创对话」所有 AI 调用中，确保每一篇内容都贴合蝴蝶标本类目审美与转化要求。
        </div>
      </div>

      <form id={formId} onSubmit={handleSave}>
        <div className="wb-field">
          <label htmlFor="agent-name" className="wb-label">
            <span>Agent 名称</span>
          </label>
          <input
            id="agent-name"
            type="text"
            required
            className="wb-input"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="例如：蝶语 · 蝴蝶标本内容创作 Agent"
          />
        </div>

        <div className="wb-field">
          <label htmlFor="agent-role" className="wb-label">
            <span>核心身份与能力定义</span>
          </label>
          <textarea
            id="agent-role"
            rows={3}
            required
            className="wb-textarea"
            value={draft.roleDefinition}
            onChange={(e) =>
              setDraft({ ...draft, roleDefinition: e.target.value })
            }
          />
        </div>

        <div className="wb-field">
          <label htmlFor="agent-tone" className="wb-label">
            <span>目标受众与表达口吻</span>
          </label>
          <textarea
            id="agent-tone"
            rows={3}
            required
            className="wb-textarea"
            value={draft.audienceAndTone}
            onChange={(e) =>
              setDraft({ ...draft, audienceAndTone: e.target.value })
            }
          />
        </div>

        <div className="wb-field">
          <label htmlFor="agent-rules" className="wb-label">
            <span>蝴蝶标本内容创作方法论与规则</span>
          </label>
          <textarea
            id="agent-rules"
            rows={4}
            required
            className="wb-textarea"
            value={draft.creationRules}
            onChange={(e) =>
              setDraft({ ...draft, creationRules: e.target.value })
            }
          />
        </div>

        <div className="wb-field">
          <label htmlFor="agent-compliance" className="wb-label">
            <span>类目合规底线（人工繁育与平台风控）</span>
          </label>
          <textarea
            id="agent-compliance"
            rows={2}
            required
            className="wb-textarea"
            value={draft.complianceGuardrails}
            onChange={(e) =>
              setDraft({ ...draft, complianceGuardrails: e.target.value })
            }
          />
        </div>

        <div className="wb-field">
          <label htmlFor="agent-custom" className="wb-label">
            <span>主理人专属补充指令（选填：常拍蝶种、装裱风格、礼赠重点等）</span>
          </label>
          <textarea
            id="agent-custom"
            rows={2}
            className="wb-textarea"
            value={draft.customInstructions}
            onChange={(e) =>
              setDraft({ ...draft, customInstructions: e.target.value })
            }
            placeholder="例如：最近主拍大蓝闪蝶和黑胡桃木框，重点突出书房晨光折射与纪念日礼盒..."
          />
        </div>

        <details className="wb-card-subtle" style={{ marginBlockStart: "0.75rem" }}>
          <summary
            style={{
              cursor: "pointer",
              fontSize: "0.82rem",
              fontWeight: 600,
              color: "var(--ink-secondary)",
            }}
          >
            展开查看编译后的 Agent 系统提示词预览
          </summary>
          <pre
            style={{
              margin: "0.65rem 0 0",
              whiteSpace: "pre-wrap",
              fontSize: "0.78rem",
              lineHeight: 1.6,
              color: "var(--ink-secondary)",
              fontFamily: "var(--font-sans)",
            }}
          >
            {compiledPreview}
          </pre>
        </details>
      </form>
    </NativeDialog>
  );
}
