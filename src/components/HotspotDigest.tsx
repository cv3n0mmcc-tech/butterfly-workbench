"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  Layers,
  ListChecks,
  MessageSquarePlus,
  Minus,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { type ComposeFinishedPostSeed } from "./ComposeFinishedPostDialog";
import {
  apiRequest,
  formatXiaohongshuClipboard,
} from "@/lib/ui-helpers";
import type {
  AnalysisQuestion,
  DraftPost,
  HotspotItem,
  PublicAppSettings,
} from "@/lib/types";

interface HotspotDigestProps {
  hotspots: HotspotItem[];
  questions: AnalysisQuestion[];
  settings: PublicAppSettings;
  todayAutoCount: number;
  fetchingDaily: boolean;
  onFetchDaily: (forceExtraCount?: number) => Promise<void>;
  onUpdateDailyLimit: (nextLimit: number) => Promise<void>;
  onOpenQuestionBank: () => void;
  onOpenManualImport: () => void;
  onHotspotsChanged: (next: HotspotItem[]) => void;
  onSendToEditor: (draft: DraftPost) => void;
  onSendToChat: (hotspot: HotspotItem) => void;
  onComposeFinishedPost: (seed: ComposeFinishedPostSeed) => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

export function HotspotDigest({
  hotspots,
  questions,
  settings,
  todayAutoCount,
  fetchingDaily,
  onFetchDaily,
  onUpdateDailyLimit,
  onOpenQuestionBank,
  onOpenManualImport,
  onHotspotsChanged,
  onSendToEditor,
  onSendToChat,
  onComposeFinishedPost,
  onMissingApiKey,
  onNotify,
}: HotspotDigestProps) {
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => {
    const first = hotspots[0]?.id;
    return first ? new Set([first]) : new Set();
  });
  const [searchText, setSearchText] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "video" | "article" | "manual">("all");
  const [industryFilter, setIndustryFilter] = useState<string>("all");
  const [reanalyzingId, setReanalyzingId] = useState<number | null>(null);
  const [sendingDraftId, setSendingDraftId] = useState<number | null>(null);

  const enabledQuestionCount = useMemo(
    () => questions.filter((q) => q.isEnabled).length,
    [questions]
  );

  const industries = useMemo(() => {
    const set = new Set<string>();
    hotspots.forEach((h) => {
      if (h.industryTag) set.add(h.industryTag);
    });
    return Array.from(set);
  }, [hotspots]);

  const filteredHotspots = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return hotspots.filter((item) => {
      if (sourceFilter !== "all" && item.sourceType !== sourceFilter) {
        return false;
      }
      if (industryFilter !== "all" && item.industryTag !== industryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.promotedProduct.toLowerCase().includes(q) ||
        item.industryTag.toLowerCase().includes(q) ||
        item.sellingFormula.toLowerCase().includes(q)
      );
    });
  }, [hotspots, searchText, sourceFilter, industryFilter]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleReanalyze = async (item: HotspotItem) => {
    setReanalyzingId(item.id);
    try {
      const updated = await apiRequest<HotspotItem>(
        `/api/hotspots/${item.id}/reanalyze`,
        { method: "POST" }
      );
      onHotspotsChanged(
        hotspots.map((h) => (h.id === updated.id ? updated : h))
      );
      onNotify("已按您最新的拆解问题库重新分析并更新推荐文案");
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "重新拆解失败");
      }
    } finally {
      setReanalyzingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/hotspots/${id}`, { method: "DELETE" });
      onHotspotsChanged(hotspots.filter((h) => h.id !== id));
      onNotify("已移除该条热点记录");
    } catch (err) {
      onNotify((err as Error).message || "删除失败");
    }
  };

  const handleCopyRecommended = async (item: HotspotItem) => {
    const formatted = formatXiaohongshuClipboard({
      title: item.recommendedCopy.titles[0] || "",
      body: item.recommendedCopy.body || "",
      tags: item.recommendedCopy.tags || [],
    });
    await navigator.clipboard.writeText(formatted);
    onNotify("已复制该条蝴蝶标本迁移推荐文案");
  };

  const handleCreateDraftAndEdit = async (item: HotspotItem) => {
    setSendingDraftId(item.id);
    try {
      const created = await apiRequest<DraftPost>("/api/drafts", {
        method: "POST",
        body: JSON.stringify({
          sourceModule: "hotspot",
          sourceRefId: item.id,
          selectedTitle:
            item.recommendedCopy.titles[0] || `借鉴${item.industryTag}种草笔记`,
          alternativeTitles: item.recommendedCopy.titles.slice(1),
          body: item.recommendedCopy.body,
          tags: item.recommendedCopy.tags,
          coverSuggestion: item.recommendedCopy.coverSuggestion || "",
          referenceAnalysis: `跨界借鉴【${item.industryTag} · ${item.promotedProduct}】卖货公式：${item.sellingFormula}`,
          status: "draft",
        }),
      });
      onSendToEditor(created);
    } catch (err) {
      onNotify((err as Error).message || "转入编辑器失败");
    } finally {
      setSendingDraftId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {/* Clean Single-Row Control Bar */}
      <section
        className="wb-card"
        aria-label="每日热点定量抓取与问题库控制"
        style={{
          padding: "0.9rem 1.25rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.85rem",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.35rem",
              fontSize: "0.84rem",
              color: "var(--ink-secondary)",
            }}
          >
            <span>每日</span>
            <button
              type="button"
              className="wb-btn wb-btn-ghost wb-btn-sm"
              style={{ padding: "0.1rem 0.3rem", minHeight: "24px" }}
              disabled={settings.dailyHotspotLimit <= 1}
              onClick={() => onUpdateDailyLimit(settings.dailyHotspotLimit - 1)}
              aria-label="减少每日热点数量"
            >
              <Minus size={13} />
            </button>
            <strong style={{ color: "var(--ink-primary)", minWidth: "1.2rem", textAlign: "center" }}>
              {settings.dailyHotspotLimit}
            </strong>
            <button
              type="button"
              className="wb-btn wb-btn-ghost wb-btn-sm"
              style={{ padding: "0.1rem 0.3rem", minHeight: "24px" }}
              disabled={settings.dailyHotspotLimit >= 20}
              onClick={() => onUpdateDailyLimit(settings.dailyHotspotLimit + 1)}
              aria-label="增加每日热点数量"
            >
              <Plus size={13} />
            </button>
            <span>条</span>
            <span className="wb-hint">（今日 {todayAutoCount}/{settings.dailyHotspotLimit}）</span>
          </div>

          <button
            type="button"
            id="btn-fetch-daily-hotspots"
            className="wb-btn wb-btn-primary wb-btn-sm"
            disabled={fetchingDaily}
            onClick={() => {
              if (!settings.hasActiveApiKey) {
                onMissingApiKey();
                return;
              }
              void onFetchDaily();
            }}
          >
            <Sparkles size={14} />
            {fetchingDaily ? "抓取拆解中..." : "立即抓取今日热点"}
          </button>

          <button
            type="button"
            className="wb-btn wb-btn-ghost wb-btn-sm"
            disabled={fetchingDaily}
            onClick={() => {
              if (!settings.hasActiveApiKey) {
                onMissingApiKey();
                return;
              }
              void onFetchDaily(2);
            }}
          >
            <PlusCircle size={14} />
            再抓 2 条
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
          <button
            type="button"
            id="btn-open-manual-hotspot"
            className="wb-btn wb-btn-ghost wb-btn-sm"
            onClick={onOpenManualImport}
          >
            <Plus size={14} />
            手动录入
          </button>
          <button
            type="button"
            id="btn-open-question-bank"
            className="wb-btn wb-btn-soft wb-btn-sm"
            onClick={onOpenQuestionBank}
          >
            <ListChecks size={14} />
            问题库（{enabledQuestionCount}）
          </button>
        </div>
      </section>

      {/* Quiet Search & Filter Bar */}
      <search
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.75rem",
          flexWrap: "wrap",
        }}
      >
        <div className="wb-chip-row">
          {(
            [
              { key: "all", label: `全部 (${hotspots.length})` },
              { key: "video", label: "视频" },
              { key: "article", label: "文章" },
              { key: "manual", label: "手动录入" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              className="wb-quiet-chip"
              data-active={sourceFilter === tab.key ? "true" : "false"}
              onClick={() => setSourceFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}

          {industries.length > 0 ? (
            <select
              aria-label="按行业筛选"
              className="wb-select"
              style={{ width: "auto", padding: "0.2rem 0.55rem", fontSize: "0.78rem", borderColor: "var(--border-hairline)" }}
              value={industryFilter}
              onChange={(e) => setIndustryFilter(e.target.value)}
            >
              <option value="all">全部行业</option>
              {industries.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div style={{ position: "relative", minWidth: "230px" }}>
          <label htmlFor="hotspot-search-input" className="visually-hidden">
            搜索产品或卖货公式
          </label>
          <Search
            size={14}
            style={{
              position: "absolute",
              left: "0.7rem",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--ink-muted)",
            }}
          />
          <input
            id="hotspot-search-input"
            type="search"
            className="wb-input"
            style={{ paddingInlineStart: "2rem", paddingBlock: "0.38rem" }}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="搜索行业、单品或推销公式..."
          />
        </div>
      </search>

      {/* Hotspot Cards */}
      <div className="wb-hotspot-list">
        {filteredHotspots.length === 0 ? (
          <div className="wb-card" style={{ textAlign: "center", paddingBlock: "2.5rem" }}>
            <p style={{ color: "var(--ink-muted)" }}>
              暂无符合筛选条件的跨界产品案例，可点击上方「获取并补齐今日热点」或「手动录入爆款案例」。
            </p>
          </div>
        ) : (
          filteredHotspots.map((item) => {
            const isExpanded = expandedIds.has(item.id);
            const isReanalyzing = reanalyzingId === item.id;

            return (
              <article key={item.id} className="wb-hotspot-card">
                <div className="wb-hotspot-header">
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                      <span className="wb-pill wb-pill-forest">
                        {item.sourceType === "video"
                          ? "🎬 高热视频"
                          : item.sourceType === "manual"
                          ? "📌 手动录入"
                          : "📰 爆品文章"}
                      </span>
                      <span className="wb-pill wb-pill-amber">
                        跨界行业：{item.industryTag}
                      </span>
                      <span className="wb-pill">
                        推销产品：{item.promotedProduct}
                      </span>
                      <span className="wb-hint">
                        {item.fetchDate} · {item.sourcePlatform}
                        {item.engagementMetric ? ` · ${item.engagementMetric}` : ""}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                      {item.originalUrl ? (
                        <a
                          href={item.originalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="wb-btn wb-btn-ghost wb-btn-sm"
                          style={{ textDecoration: "none" }}
                        >
                          原内容
                          <ExternalLink size={13} />
                        </a>
                      ) : null}
                      <button
                        type="button"
                        className="wb-btn wb-btn-ghost wb-btn-sm"
                        onClick={() => handleDelete(item.id)}
                        aria-label="删除该条热点"
                      >
                        <Trash2 size={14} />
                      </button>
                      <button
                        type="button"
                        className="wb-btn wb-btn-sm"
                        aria-expanded={isExpanded}
                        onClick={() => toggleExpand(item.id)}
                      >
                        {isExpanded ? (
                          <>
                            收起拆解 <ChevronUp size={14} />
                          </>
                        ) : (
                          <>
                            展开问答与推荐文案 <ChevronDown size={14} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <h3 style={{ fontSize: "1.02rem", fontWeight: 600 }}>
                    {item.title}
                  </h3>
                  <p style={{ fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                    {item.summaryOrContent}
                  </p>

                  {item.sellingFormula ? (
                    <div className="wb-formula-bar">
                      <strong>提炼推销公式：</strong>
                      {item.sellingFormula}
                    </div>
                  ) : null}
                </div>

                {isExpanded ? (
                  <div className="wb-hotspot-detail">
                    {/* Left: Custom Question Answers */}
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBlockEnd: "0.65rem",
                        }}
                      >
                        <strong style={{ fontSize: "0.9rem" }}>
                          产品推销逻辑深度问答（{item.answers.length} 问）
                        </strong>
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                          <button
                            type="button"
                            className="wb-btn wb-btn-ghost wb-btn-sm"
                            onClick={onOpenQuestionBank}
                          >
                            <ListChecks size={13} />
                            增删改问题
                          </button>
                          <button
                            type="button"
                            className="wb-btn wb-btn-ghost wb-btn-sm"
                            disabled={isReanalyzing}
                            onClick={() => void handleReanalyze(item)}
                          >
                            <RefreshCw size={13} />
                            {isReanalyzing ? "重新拆解中..." : "按最新问题重拆"}
                          </button>
                        </div>
                      </div>

                      {item.answers.map((ans, idx) => {
                        const live = questions.find((q) => q.id === ans.questionId);
                        const label =
                          live?.labelCode ||
                          (ans.labelCode && ans.labelCode.length <= 2
                            ? ans.labelCode
                            : String.fromCharCode(97 + idx));
                        const text = ans.questionText || live?.questionText || "（该问题已被删除）";
                        return (
                        <div key={`${item.id}-q-${ans.questionId}-${idx}`} className="wb-qa-item">
                          <div className="wb-qa-q">
                            <span className="wb-qa-badge">{label}</span>
                            <span>{text}</span>
                          </div>
                          <p style={{ fontSize: "0.855rem", color: "var(--ink-secondary)" }}>
                            {ans.answer}
                          </p>
                        </div>
                        );
                      })}
                    </div>

                    {/* Right: Migrated Butterfly Specimen Copy */}
                    <div
                      className="wb-card"
                      style={{
                        padding: "1rem 1.1rem",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: "0.75rem",
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                          <strong style={{ fontSize: "0.9rem", color: "var(--accent-forest)" }}>
                            🦋 跨界迁移 · 蝴蝶标本推荐文案
                          </strong>
                        </div>

                        {item.recommendedCopy.migrationNote ? (
                          <div className="wb-hint" style={{ backgroundColor: "var(--bg-subtle)", padding: "0.45rem 0.65rem", borderRadius: "var(--radius-sm)" }}>
                            <strong>迁移思路：</strong>
                            {item.recommendedCopy.migrationNote}
                          </div>
                        ) : null}

                        <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                          {item.recommendedCopy.titles.map((t, i) => (
                            <div
                              key={`${item.id}-t-${i}`}
                              style={{
                                fontSize: "0.86rem",
                                fontWeight: i === 0 ? 600 : 400,
                                color:
                                  i === 0
                                    ? "var(--ink-primary)"
                                    : "var(--ink-secondary)",
                              }}
                            >
                              {i === 0 ? "主推标题：" : `备选 ${i + 1}：`}
                              {t}
                            </div>
                          ))}
                        </div>

                        <div
                          style={{
                            fontSize: "0.85rem",
                            whiteSpace: "pre-wrap",
                            color: "var(--ink-primary)",
                            backgroundColor: "var(--bg-subtle)",
                            padding: "0.75rem",
                            borderRadius: "var(--radius-sm)",
                            maxHeight: "230px",
                            overflowY: "auto",
                          }}
                        >
                          {item.recommendedCopy.body}
                        </div>

                        {item.recommendedCopy.tags?.length ? (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                            {item.recommendedCopy.tags.map((tag) => (
                              <span key={tag} className="wb-pill wb-pill-forest">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: "0.45rem",
                          flexWrap: "wrap",
                          justifyContent: "flex-end",
                          paddingBlockStart: "0.6rem",
                          borderBlockStart: "1px solid var(--border-hairline)",
                        }}
                      >
                        <button
                          type="button"
                          className="wb-btn wb-btn-sm"
                          onClick={() => void handleCopyRecommended(item)}
                        >
                          <Copy size={13} />
                          复制文案
                        </button>
                        <button
                          type="button"
                          className="wb-btn wb-btn-sm"
                          onClick={() => onSendToChat(item)}
                        >
                          <MessageSquarePlus size={13} />
                          带入 AI 对话深改
                        </button>
                        <button
                          type="button"
                          className="wb-btn wb-btn-sm"
                          disabled={sendingDraftId === item.id}
                          onClick={() => void handleCreateDraftAndEdit(item)}
                        >
                          <Edit3 size={13} />
                          {sendingDraftId === item.id
                            ? "转入中..."
                            : "送入编辑器精修"}
                        </button>
                        <button
                          type="button"
                          className="wb-btn wb-btn-primary wb-btn-sm"
                          onClick={() =>
                            onComposeFinishedPost({
                              sourceModule: "hotspot",
                              title:
                                item.recommendedCopy.titles[0] ||
                                `借鉴${item.industryTag}种草笔记`,
                              body: item.recommendedCopy.body,
                              tags: item.recommendedCopy.tags || ["蝴蝶标本"],
                            })
                          }
                        >
                          <Layers size={13} />
                          合成成品文案
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
