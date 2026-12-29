"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { NativeDialog } from "./NativeDialog";
import { apiRequest } from "@/lib/ui-helpers";
import type { AnalysisQuestion } from "@/lib/types";

interface QuestionBankDialogProps {
  open: boolean;
  onClose: () => void;
  questions: AnalysisQuestion[];
  onQuestionsChanged: (next: AnalysisQuestion[]) => void;
  onNotify: (msg: string) => void;
}

export function QuestionBankDialog({
  open,
  onClose,
  questions,
  onQuestionsChanged,
  onNotify,
}: QuestionBankDialogProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [newQuestionText, setNewQuestionText] = useState("");
  const [newPromptHint, setNewPromptHint] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editQuestionText, setEditQuestionText] = useState("");
  const [editPromptHint, setEditPromptHint] = useState("");
  const [busy, setBusy] = useState(false);

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return questions;
    return questions.filter(
      (item) =>
        item.questionText.toLowerCase().includes(q) ||
        item.promptHint.toLowerCase().includes(q) ||
        item.labelCode.toLowerCase().includes(q)
    );
  }, [questions, searchQuery]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionText.trim()) return;
    setBusy(true);
    try {
      await apiRequest<AnalysisQuestion>("/api/questions", {
        method: "POST",
        body: JSON.stringify({
          questionText: newQuestionText.trim(),
          promptHint: newPromptHint.trim(),
          isEnabled: true,
        }),
      });
      const latest = await apiRequest<AnalysisQuestion[]>("/api/questions");
      onQuestionsChanged(latest);
      setNewQuestionText("");
      setNewPromptHint("");
      onNotify("已添加新的拆解问题");
    } catch (err) {
      onNotify((err as Error).message || "添加问题失败");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleEnabled = async (item: AnalysisQuestion) => {
    setBusy(true);
    try {
      await apiRequest<AnalysisQuestion>(`/api/questions/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ isEnabled: !item.isEnabled }),
      });
      const latest = await apiRequest<AnalysisQuestion[]>("/api/questions");
      onQuestionsChanged(latest);
    } catch (err) {
      onNotify((err as Error).message || "更新状态失败");
    } finally {
      setBusy(false);
    }
  };

  const handleStartEdit = (item: AnalysisQuestion) => {
    setEditingId(item.id);
    setEditQuestionText(item.questionText);
    setEditPromptHint(item.promptHint);
  };

  const handleSaveEdit = async (id: number) => {
    if (!editQuestionText.trim()) return;
    setBusy(true);
    try {
      await apiRequest<AnalysisQuestion>(`/api/questions/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          questionText: editQuestionText.trim(),
          promptHint: editPromptHint.trim(),
        }),
      });
      const latest = await apiRequest<AnalysisQuestion[]>("/api/questions");
      onQuestionsChanged(latest);
      setEditingId(null);
      onNotify("问题内容已更新");
    } catch (err) {
      onNotify((err as Error).message || "保存失败");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    setBusy(true);
    try {
      await apiRequest(`/api/questions/${id}`, { method: "DELETE" });
      const latest = await apiRequest<AnalysisQuestion[]>("/api/questions");
      onQuestionsChanged(latest);
      onNotify("已删除该拆解问题");
    } catch (err) {
      onNotify((err as Error).message || "删除失败");
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= questions.length) return;
    const copy = [...questions];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    setBusy(true);
    try {
      const latest = await apiRequest<AnalysisQuestion[]>("/api/questions", {
        method: "PATCH",
        body: JSON.stringify({
          action: "reorder",
          orderedIds: copy.map((q) => q.id),
        }),
      });
      onQuestionsChanged(latest);
    } catch (err) {
      onNotify((err as Error).message || "排序更新失败");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      const latest = await apiRequest<AnalysisQuestion[]>("/api/questions", {
        method: "PATCH",
        body: JSON.stringify({ action: "reset" }),
      });
      onQuestionsChanged(latest);
      onNotify("已恢复默认 a / b / c 核心三问");
    } catch (err) {
      onNotify((err as Error).message || "恢复默认失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title="管理热点卖货逻辑拆解问题库"
      maxWidth="720px"
      footer={
        <>
          <button
            type="button"
            className="wb-btn wb-btn-sm"
            disabled={busy}
            onClick={handleReset}
          >
            <RotateCcw size={14} />
            恢复默认 a/b/c 三问
          </button>
          <button type="button" className="wb-btn wb-btn-primary" onClick={onClose}>
            完成
          </button>
        </>
      }
    >
      <p className="wb-hint" style={{ marginBlockEnd: "0.85rem" }}>
        AI 每天拆解跨界产品视频与文章时，会严格逐条回答下方已启用的问题。支持随时增、删、改、查与排序；修改后也可在任意热点卡片点击「按最新问题重拆」。
      </p>

      {/* Search questions */}
      <search style={{ marginBlockEnd: "1rem" }}>
        <div style={{ position: "relative" }}>
          <label htmlFor="question-search-input" className="visually-hidden">
            查询我的拆解问题
          </label>
          <Search
            size={15}
            style={{
              position: "absolute",
              left: "0.75rem",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--ink-muted)",
            }}
          />
          <input
            id="question-search-input"
            type="search"
            className="wb-input"
            style={{ paddingInlineStart: "2.15rem" }}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="输入关键词查询问题（例如：点进来、看完、买、评论区...）"
          />
        </div>
      </search>

      {/* Question list */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", marginBlockEnd: "1.25rem" }}>
        {filteredQuestions.length === 0 ? (
          <div className="wb-card-subtle" style={{ textAlign: "center", color: "var(--ink-muted)" }}>
            没有找到匹配的拆解问题
          </div>
        ) : (
          filteredQuestions.map((item) => {
            const fullIndex = questions.findIndex((q) => q.id === item.id);
            const isEditing = editingId === item.id;

            return (
              <div
                key={item.id}
                className="wb-card-subtle"
                style={{
                  backgroundColor: item.isEnabled
                    ? "var(--bg-surface)"
                    : "var(--bg-subtle)",
                  opacity: item.isEnabled ? 1 : 0.72,
                }}
              >
                {isEditing ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    <label htmlFor={`edit-q-${item.id}`} className="wb-label">
                      编辑问题 ({item.labelCode})
                    </label>
                    <input
                      id={`edit-q-${item.id}`}
                      type="text"
                      className="wb-input"
                      value={editQuestionText}
                      onChange={(e) => setEditQuestionText(e.target.value)}
                    />
                    <input
                      type="text"
                      className="wb-input"
                      value={editPromptHint}
                      onChange={(e) => setEditPromptHint(e.target.value)}
                      placeholder="给 AI 的拆解侧重提示（选填）"
                    />
                    <div style={{ display: "flex", gap: "0.4rem", justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="wb-btn wb-btn-sm"
                        onClick={() => setEditingId(null)}
                      >
                        <X size={13} />
                        取消
                      </button>
                      <button
                        type="button"
                        className="wb-btn wb-btn-primary wb-btn-sm"
                        disabled={busy}
                        onClick={() => handleSaveEdit(item.id)}
                      >
                        <Check size={13} />
                        保存修改
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: "0.75rem",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
                      <input
                        type="checkbox"
                        id={`toggle-q-${item.id}`}
                        checked={item.isEnabled}
                        disabled={busy}
                        onChange={() => handleToggleEnabled(item)}
                        style={{ marginBlockStart: "0.28rem", accentColor: "var(--accent-forest)" }}
                      />
                      <div>
                        <label
                          htmlFor={`toggle-q-${item.id}`}
                          style={{
                            fontWeight: 600,
                            fontSize: "0.9rem",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.4rem",
                          }}
                        >
                          <span className="wb-qa-badge">{item.labelCode}</span>
                          <span>{item.questionText}</span>
                        </label>
                        {item.promptHint ? (
                          <div className="wb-hint" style={{ marginBlockStart: "0.2rem" }}>
                            AI 拆解侧重：{item.promptHint}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "0.2rem", flexShrink: 0 }}>
                      {!searchQuery.trim() ? (
                        <>
                          <button
                            type="button"
                            className="wb-btn wb-btn-ghost wb-btn-sm"
                            disabled={busy || fullIndex <= 0}
                            onClick={() => handleMove(fullIndex, -1)}
                            aria-label="上移问题"
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="wb-btn wb-btn-ghost wb-btn-sm"
                            disabled={busy || fullIndex >= questions.length - 1}
                            onClick={() => handleMove(fullIndex, 1)}
                            aria-label="下移问题"
                          >
                            <ArrowDown size={14} />
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="wb-btn wb-btn-ghost wb-btn-sm"
                        onClick={() => handleStartEdit(item)}
                        aria-label="修改问题"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        className="wb-btn wb-btn-ghost wb-btn-sm"
                        style={{ color: "var(--danger-coral)" }}
                        disabled={busy}
                        onClick={() => handleDelete(item.id)}
                        aria-label="删除问题"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add new custom question */}
      <form
        onSubmit={handleAdd}
        className="wb-card-subtle"
        style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}
      >
        <div className="wb-label">新增自定义拆解问题</div>
        <label htmlFor="new-question-text" className="visually-hidden">
          新问题内容
        </label>
        <input
          id="new-question-text"
          name="questionText"
          type="text"
          required
          className="wb-input"
          value={newQuestionText}
          onChange={(e) => setNewQuestionText(e.target.value)}
          placeholder="例如：评论区买家最担心的售后或价格顾虑是如何被打消的？"
        />
        <label htmlFor="new-question-hint" className="visually-hidden">
          AI 拆解提示
        </label>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <input
            id="new-question-hint"
            name="promptHint"
            type="text"
            className="wb-input"
            value={newPromptHint}
            onChange={(e) => setNewPromptHint(e.target.value)}
            placeholder="选填：给 AI 的分析角度提示..."
          />
          <button
            type="submit"
            className="wb-btn wb-btn-primary"
            disabled={busy}
          >
            <Plus size={15} />
            添加问题
          </button>
        </div>
      </form>
    </NativeDialog>
  );
}
