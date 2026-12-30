"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Camera,
  FileText,
  Flame,
  Image as ImageIcon,
  MessageSquare,
  Settings,
  Sparkles,
} from "lucide-react";
import { AgentDefinitionDialog } from "./AgentDefinitionDialog";
import { DraftLibrary } from "./DraftLibrary";
import { HotspotDigest } from "./HotspotDigest";
import { InspirationChat } from "./InspirationChat";
import { ManualHotspotDialog } from "./ManualHotspotDialog";
import { PhotoStudio } from "./PhotoStudio";
import { QuestionBankDialog } from "./QuestionBankDialog";
import { ScreenshotStudio } from "./ScreenshotStudio";
import { SettingsDialog } from "./SettingsDialog";
import { apiRequest } from "@/lib/ui-helpers";
import type {
  AnalysisQuestion,
  ChatSession,
  DraftPost,
  HotspotItem,
  PostPhoto,
  PublicAppSettings,
} from "@/lib/types";

export type WorkbenchTab =
  | "screenshot"
  | "photos"
  | "hotspots"
  | "chat"
  | "drafts";

export interface InitialWorkbenchData {
  today: string;
  todayAutoCount: number;
  settings: PublicAppSettings;
  photos: PostPhoto[];
  questions: AnalysisQuestion[];
  hotspots: HotspotItem[];
  drafts: DraftPost[];
  chatSessions: ChatSession[];
}

const TAB_META: Record<
  WorkbenchTab,
  { title: string; subtitle: string }
> = {
  screenshot: {
    title: "平台截图仿写 · 图文点击勾子拆解与文案扩展",
    subtitle:
      "拆解参考帖「标题 + 图」配合吸引用户点击进入的勾子逻辑 → 仿写蝴蝶标本标题 → 继而扩展完整小红书文案",
  },
  photos: {
    title: "帖子配图工坊 · 实拍上传与 AI 按要求调整图片",
    subtitle:
      "上传您自己拍摄的蝴蝶标本帖子配图，输入光线、背景、色调或构图要求，由 AI 精修出图并支持原图对比与版本回溯",
  },
  hotspots: {
    title: "每日跨界卖货逻辑日报",
    subtitle:
      "严格剔除泛娱乐八卦，每日定量拆解跨行业好物视频与文章的推销逻辑（支持自定义问题库增删改查）并输出标本迁移文案",
  },
  chat: {
    title: "AI 灵感共创对话室",
    subtitle:
      "与蝴蝶标本内容创作 Agent 对话碰撞选题、构思与配图画面，右侧实时同步并可在线编辑小红书帖子成稿",
  },
  drafts: {
    title: "统一草稿内容库",
    subtitle:
      "集中管理截图仿写、卖货日报与灵感对话产出的所有稿件，支持状态流转、合规检查与一键复制发布",
  },
};

export function WorkbenchApp({
  initialData,
}: {
  initialData: InitialWorkbenchData;
}) {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("screenshot");
  const [settings, setSettings] = useState<PublicAppSettings>(
    initialData.settings
  );
  const [photos, setPhotos] = useState<PostPhoto[]>(initialData.photos);
  const [activeCoverUrl, setActiveCoverUrl] = useState<string | undefined>(
    initialData.photos[0]?.currentUrl
  );
  const [questions, setQuestions] = useState<AnalysisQuestion[]>(
    initialData.questions
  );
  const [hotspots, setHotspots] = useState<HotspotItem[]>(
    initialData.hotspots
  );
  const [drafts, setDrafts] = useState<DraftPost[]>(initialData.drafts);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(
    initialData.chatSessions
  );
  const [todayAutoCount, setTodayAutoCount] = useState<number>(
    initialData.todayAutoCount
  );

  const [focusedDraftId, setFocusedDraftId] = useState<number | null>(null);
  const [preselectedChatHotspot, setPreselectedChatHotspot] =
    useState<HotspotItem | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [highlightMissingKey, setHighlightMissingKey] = useState(false);
  const [agentDialogOpen, setAgentDialogOpen] = useState(false);
  const [questionBankOpen, setQuestionBankOpen] = useState(false);
  const [manualHotspotOpen, setManualHotspotOpen] = useState(false);

  const [fetchingDaily, setFetchingDaily] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoCatchupTriggeredRef = useRef(false);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3600);
  }, []);

  const handleMissingApiKey = useCallback(() => {
    setHighlightMissingKey(true);
    setSettingsOpen(true);
  }, []);

  const handleFetchDaily = useCallback(
    async (forceExtraCount?: number) => {
      setFetchingDaily(true);
      try {
        const res = await apiRequest<{
          added: HotspotItem[];
          skippedReason?: string;
          todayAutoCount: number;
          items: HotspotItem[];
        }>("/api/hotspots/fetch", {
          method: "POST",
          body: JSON.stringify({ forceExtraCount }),
        });
        setHotspots(res.items);
        setTodayAutoCount(res.todayAutoCount);
        if (res.added.length > 0) {
          notify(`成功获取并拆解 ${res.added.length} 条跨行业产品卖货热点`);
        } else if (res.skippedReason) {
          notify(res.skippedReason);
        }
      } catch (err) {
        const typed = err as Error & { code?: string };
        if (typed.code === "MISSING_API_KEY") {
          handleMissingApiKey();
        } else {
          notify(typed.message || "获取热点失败");
        }
      } finally {
        setFetchingDaily(false);
      }
    },
    [handleMissingApiKey, notify]
  );

  useEffect(() => {
    if (
      !autoCatchupTriggeredRef.current &&
      settings.hasActiveApiKey &&
      todayAutoCount < settings.dailyHotspotLimit
    ) {
      autoCatchupTriggeredRef.current = true;
      void handleFetchDaily();
    }
  }, [
    settings.hasActiveApiKey,
    settings.dailyHotspotLimit,
    todayAutoCount,
    handleFetchDaily,
  ]);

  const handleUpdateDailyLimit = async (nextLimit: number) => {
    const clamped = Math.max(1, Math.min(20, nextLimit));
    try {
      const updated = await apiRequest<PublicAppSettings>("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ dailyHotspotLimit: clamped }),
      });
      setSettings(updated);
      notify(`已将每日热点获取数量设为 ${clamped} 条`);
    } catch (err) {
      notify((err as Error).message || "更新每日数量失败");
    }
  };

  return (
    <div className="wb-shell">
      {/* Left Minimalist Navigation Sidebar */}
      <aside className="wb-sidebar">
        <div>
          <div className="wb-brand">
            <img
              src="/images/morpho-emblem.jpg"
              alt="蓝闪蝶标本徽标"
              className="wb-brand-thumb"
            />
            <div>
              <h1 className="wb-brand-title">蝶语工作台</h1>
              <p className="wb-brand-sub">蝴蝶标本内容创作 Agent</p>
            </div>
          </div>

          <nav aria-label="主功能导航">
            <ul className="wb-nav-list">
              <li>
                <button
                  type="button"
                  id="nav-tab-screenshot"
                  className="wb-nav-btn"
                  aria-current={activeTab === "screenshot" ? "page" : undefined}
                  onClick={() => setActiveTab("screenshot")}
                >
                  <span className="wb-nav-btn-left">
                    <Camera size={17} />
                    <span>截图仿写</span>
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  id="nav-tab-photos"
                  className="wb-nav-btn"
                  aria-current={activeTab === "photos" ? "page" : undefined}
                  onClick={() => setActiveTab("photos")}
                >
                  <span className="wb-nav-btn-left">
                    <ImageIcon size={17} />
                    <span>帖子配图</span>
                  </span>
                  <span className="wb-pill">{photos.length}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  id="nav-tab-hotspots"
                  className="wb-nav-btn"
                  aria-current={activeTab === "hotspots" ? "page" : undefined}
                  onClick={() => setActiveTab("hotspots")}
                >
                  <span className="wb-nav-btn-left">
                    <Flame size={17} />
                    <span>卖货逻辑日报</span>
                  </span>
                  <span className="wb-pill">
                    {todayAutoCount}/{settings.dailyHotspotLimit}
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  id="nav-tab-chat"
                  className="wb-nav-btn"
                  aria-current={activeTab === "chat" ? "page" : undefined}
                  onClick={() => setActiveTab("chat")}
                >
                  <span className="wb-nav-btn-left">
                    <MessageSquare size={17} />
                    <span>灵感共创</span>
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  id="nav-tab-drafts"
                  className="wb-nav-btn"
                  aria-current={activeTab === "drafts" ? "page" : undefined}
                  onClick={() => setActiveTab("drafts")}
                >
                  <span className="wb-nav-btn-left">
                    <FileText size={17} />
                    <span>草稿内容库</span>
                  </span>
                  <span className="wb-pill">{drafts.length}</span>
                </button>
              </li>
            </ul>
          </nav>
        </div>

        <div className="wb-sidebar-footer">
          <button
            type="button"
            id="btn-open-agent-definition"
            className="wb-nav-btn"
            onClick={() => setAgentDialogOpen(true)}
          >
            <span className="wb-nav-btn-left">
              <Bot size={16} />
              <span>Agent 定义</span>
            </span>
            <span className="wb-pill wb-pill-forest">已启用</span>
          </button>
          <button
            type="button"
            id="btn-open-ai-settings"
            className="wb-nav-btn"
            onClick={() => {
              setHighlightMissingKey(false);
              setSettingsOpen(true);
            }}
          >
            <span className="wb-nav-btn-left">
              <Settings size={16} />
              <span>AI 接口设置</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Canvas */}
      <main className="wb-main">
        <header className="wb-topbar">
          <div className="wb-topbar-heading">
            <h2 className="wb-topbar-title">{TAB_META[activeTab].title}</h2>
            <p className="wb-topbar-desc">{TAB_META[activeTab].subtitle}</p>
          </div>

          <div className="wb-topbar-actions">
            <button
              type="button"
              id="topbar-agent-btn"
              className="wb-btn wb-btn-sm wb-btn-soft"
              title={settings.agentDefinition.name}
              onClick={() => setAgentDialogOpen(true)}
            >
              <Bot size={14} />
              <span>蝴蝶标本创作 Agent</span>
            </button>

            <button
              type="button"
              className="wb-btn wb-btn-sm"
              onClick={() => setActiveTab("hotspots")}
            >
              <Flame size={14} style={{ color: "var(--accent-amber)" }} />
              今日热点 {todayAutoCount} / {settings.dailyHotspotLimit}
            </button>

            <button
              type="button"
              id="topbar-ai-status-btn"
              className={`wb-btn wb-btn-sm ${
                settings.hasActiveApiKey ? "wb-btn-soft" : ""
              }`}
              onClick={() => {
                setHighlightMissingKey(!settings.hasActiveApiKey);
                setSettingsOpen(true);
              }}
            >
              <span
                className="wb-dot"
                style={{
                  color: settings.hasActiveApiKey
                    ? "var(--accent-forest)"
                    : "var(--accent-amber)",
                }}
              />
              {settings.hasActiveApiKey
                ? settings.activeModelDisplay
                : `${settings.activeModelDisplay}（配置密钥）`}
            </button>
          </div>
        </header>

        <div className="wb-content">
          {activeTab === "screenshot" ? (
            <ScreenshotStudio
              photos={photos}
              hasActiveApiKey={settings.hasActiveApiKey}
              activeCoverUrl={activeCoverUrl}
              onSelectCoverUrl={setActiveCoverUrl}
              onOpenPhotoStudio={() => setActiveTab("photos")}
              onDraftSaved={(created) => {
                setDrafts((prev) => [created, ...prev]);
              }}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          ) : null}

          {activeTab === "photos" ? (
            <PhotoStudio
              photos={photos}
              settings={settings}
              activeCoverUrl={activeCoverUrl}
              onPhotosChanged={setPhotos}
              onUseAsCover={(url) => {
                setActiveCoverUrl(url);
                notify("已设为当前帖子封面预览，可在「截图仿写」和「灵感共创」的手机预览中使用");
              }}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          ) : null}

          {activeTab === "hotspots" ? (
            <HotspotDigest
              hotspots={hotspots}
              questions={questions}
              settings={settings}
              todayAutoCount={todayAutoCount}
              fetchingDaily={fetchingDaily}
              onFetchDaily={handleFetchDaily}
              onUpdateDailyLimit={handleUpdateDailyLimit}
              onOpenQuestionBank={() => setQuestionBankOpen(true)}
              onOpenManualImport={() => setManualHotspotOpen(true)}
              onHotspotsChanged={setHotspots}
              onSendToEditor={(draft) => {
                setDrafts((prev) => [draft, ...prev]);
                setFocusedDraftId(draft.id);
                setActiveTab("drafts");
                notify("已生成草稿并打开在线编辑器");
              }}
              onSendToChat={(hotspot) => {
                setPreselectedChatHotspot(hotspot);
                setActiveTab("chat");
                notify(`已将「${hotspot.industryTag}」卖货逻辑挂载到灵感对话室`);
              }}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          ) : null}

          {activeTab === "chat" ? (
            <InspirationChat
              sessions={chatSessions}
              photos={photos}
              hotspots={hotspots}
              agentDefinition={settings.agentDefinition}
              activeCoverUrl={activeCoverUrl}
              onSelectCoverUrl={setActiveCoverUrl}
              onOpenAgentDefinition={() => setAgentDialogOpen(true)}
              preselectedHotspot={preselectedChatHotspot}
              onClearPreselectedHotspot={() => setPreselectedChatHotspot(null)}
              onSessionsChanged={setChatSessions}
              onDraftSaved={(saved) => setDrafts((prev) => [saved, ...prev])}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          ) : null}

          {activeTab === "drafts" ? (
            <DraftLibrary
              drafts={drafts}
              photos={photos}
              focusedDraftId={focusedDraftId}
              onDraftsChanged={setDrafts}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          ) : null}
        </div>
      </main>

      {/* Dialogs */}
      <SettingsDialog
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          setHighlightMissingKey(false);
        }}
        settings={settings}
        highlightMissingKey={highlightMissingKey}
        onUpdated={setSettings}
        onNotify={notify}
      />

      <AgentDefinitionDialog
        open={agentDialogOpen}
        onClose={() => setAgentDialogOpen(false)}
        settings={settings}
        onSettingsChanged={setSettings}
        onNotify={notify}
      />

      <QuestionBankDialog
        open={questionBankOpen}
        onClose={() => setQuestionBankOpen(false)}
        questions={questions}
        onQuestionsChanged={setQuestions}
        onNotify={notify}
      />

      <ManualHotspotDialog
        open={manualHotspotOpen}
        onClose={() => setManualHotspotOpen(false)}
        onCreated={(created) => setHotspots((prev) => [created, ...prev])}
        onMissingApiKey={handleMissingApiKey}
        onNotify={notify}
      />

      {toastMessage ? (
        <div role="status" aria-live="polite" className="wb-toast">
          <Sparkles size={15} />
          <span>{toastMessage}</span>
        </div>
      ) : null}
    </div>
  );
}
