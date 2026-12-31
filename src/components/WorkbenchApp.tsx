"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpenCheck,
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
import {
  ComposeFinishedPostDialog,
  type ComposeFinishedPostSeed,
} from "./ComposeFinishedPostDialog";
import { DraftLibrary } from "./DraftLibrary";
import { FinishedPostsLibrary } from "./FinishedPostsLibrary";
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
  FinishedPost,
  HotspotItem,
  PostPhoto,
  PublicAppSettings,
} from "@/lib/types";

export type WorkbenchTab =
  | "screenshot"
  | "photos"
  | "hotspots"
  | "chat"
  | "finished"
  | "drafts";

export interface InitialWorkbenchData {
  today: string;
  todayAutoCount: number;
  settings: PublicAppSettings;
  photos: PostPhoto[];
  questions: AnalysisQuestion[];
  hotspots: HotspotItem[];
  drafts: DraftPost[];
  finishedPosts: FinishedPost[];
  chatSessions: ChatSession[];
}

const TAB_TITLE: Record<WorkbenchTab, string> = {
  screenshot: "截图仿写",
  photos: "帖子配图",
  hotspots: "卖货日报",
  chat: "灵感共创",
  finished: "成品文案",
  drafts: "草稿库",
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
  const [finishedPosts, setFinishedPosts] = useState<FinishedPost[]>(
    initialData.finishedPosts
  );
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(
    initialData.chatSessions
  );
  const [todayAutoCount, setTodayAutoCount] = useState<number>(
    initialData.todayAutoCount
  );

  const [focusedDraftId, setFocusedDraftId] = useState<number | null>(null);
  const [focusedFinishedPostId, setFocusedFinishedPostId] = useState<
    number | null
  >(null);
  const [composeDialogOpen, setComposeDialogOpen] = useState(false);
  const [composeSeed, setComposeSeed] =
    useState<ComposeFinishedPostSeed | null>(null);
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

  const openComposeFinishedPost = useCallback(
    (seed: ComposeFinishedPostSeed) => {
      setComposeSeed(seed);
      setComposeDialogOpen(true);
    },
    []
  );

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3400);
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
          notify(`已获取并拆解 ${res.added.length} 条跨界卖货热点`);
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
      notify(`每日热点数量已设为 ${clamped} 条`);
    } catch (err) {
      notify((err as Error).message || "更新每日数量失败");
    }
  };

  return (
    <div className="wb-shell">
      {/* Slim Left Sidebar */}
      <aside className="wb-sidebar">
        <div>
          <div className="wb-brand">
            <img
              src="/images/morpho-emblem.jpg"
              alt="蝶语徽标"
              className="wb-brand-thumb"
            />
            <h1 className="wb-brand-title">蝶语</h1>
          </div>

          <nav aria-label="主导航">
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
                    <Camera size={16} />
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
                    <ImageIcon size={16} />
                    <span>帖子配图</span>
                  </span>
                  <span className="wb-nav-count">{photos.length}</span>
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
                    <Flame size={16} />
                    <span>卖货日报</span>
                  </span>
                  <span className="wb-nav-count">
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
                    <MessageSquare size={16} />
                    <span>灵感共创</span>
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  id="nav-tab-finished"
                  className="wb-nav-btn"
                  aria-current={activeTab === "finished" ? "page" : undefined}
                  onClick={() => setActiveTab("finished")}
                >
                  <span className="wb-nav-btn-left">
                    <BookOpenCheck size={16} />
                    <span>成品文案</span>
                  </span>
                  <span className="wb-nav-count">{finishedPosts.length}</span>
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
                    <FileText size={16} />
                    <span>草稿库</span>
                  </span>
                  <span className="wb-nav-count">{drafts.length}</span>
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
              <Bot size={15} />
              <span>Agent 定义</span>
            </span>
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
              <Settings size={15} />
              <span>AI 设置</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Quiet Single-Line Topbar + Main Canvas */}
      <main className="wb-main">
        <header className="wb-topbar">
          <h2 className="wb-topbar-title">{TAB_TITLE[activeTab]}</h2>

          <div className="wb-topbar-actions">
            <button
              type="button"
              id="topbar-agent-btn"
              className="wb-btn wb-btn-ghost wb-btn-sm"
              title={settings.agentDefinition.name}
              onClick={() => setAgentDialogOpen(true)}
            >
              <Bot size={14} style={{ color: "var(--accent-forest)" }} />
              <span>蝴蝶标本创作 Agent</span>
            </button>

            <button
              type="button"
              id="topbar-ai-status-btn"
              className="wb-btn wb-btn-sm"
              style={{ borderColor: "var(--border-hairline)" }}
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
                : "配置 API Key"}
            </button>
          </div>
        </header>

        <div className="wb-content">
          <div hidden={activeTab !== "screenshot"}>
            <ScreenshotStudio
              isActive={activeTab === "screenshot"}
              photos={photos}
              hasActiveApiKey={settings.hasActiveApiKey}
              activeCoverUrl={activeCoverUrl}
              onSelectCoverUrl={setActiveCoverUrl}
              onOpenPhotoStudio={() => setActiveTab("photos")}
              onDraftSaved={(created) => {
                setDrafts((prev) => [created, ...prev]);
              }}
              onComposeFinishedPost={openComposeFinishedPost}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          </div>

          <div hidden={activeTab !== "photos"}>
            <PhotoStudio
              isActive={activeTab === "photos"}
              photos={photos}
              settings={settings}
              activeCoverUrl={activeCoverUrl}
              onPhotosChanged={setPhotos}
              onUseAsCover={(url) => {
                setActiveCoverUrl(url);
                notify("已设为当前帖子封面预览");
              }}
              onComposeWithPhoto={(photo) =>
                openComposeFinishedPost({
                  sourceModule: "photos",
                  preselectedPhotoIds: [photo.id],
                })
              }
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          </div>

          <div hidden={activeTab !== "hotspots"}>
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
                notify("已生成草稿并打开编辑器");
              }}
              onSendToChat={(hotspot) => {
                setPreselectedChatHotspot(hotspot);
                setActiveTab("chat");
                notify(`已挂载「${hotspot.industryTag}」卖货逻辑`);
              }}
              onComposeFinishedPost={openComposeFinishedPost}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          </div>

          <div hidden={activeTab !== "chat"}>
            <InspirationChat
              sessions={chatSessions}
              photos={photos}
              hotspots={hotspots}
              hasActiveApiKey={settings.hasActiveApiKey}
              agentDefinition={settings.agentDefinition}
              activeCoverUrl={activeCoverUrl}
              onSelectCoverUrl={setActiveCoverUrl}
              onOpenAgentDefinition={() => setAgentDialogOpen(true)}
              preselectedHotspot={preselectedChatHotspot}
              onClearPreselectedHotspot={() => setPreselectedChatHotspot(null)}
              onSessionsChanged={setChatSessions}
              onDraftSaved={(saved) => setDrafts((prev) => [saved, ...prev])}
              onComposeFinishedPost={openComposeFinishedPost}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          </div>

          <div hidden={activeTab !== "finished"}>
            <FinishedPostsLibrary
              finishedPosts={finishedPosts}
              photos={photos}
              hasActiveApiKey={settings.hasActiveApiKey}
              focusedFinishedPostId={focusedFinishedPostId}
              onClearFocusedFinishedPost={() => setFocusedFinishedPostId(null)}
              onFinishedPostsChanged={setFinishedPosts}
              onPhotosChanged={setPhotos}
              onRequestCompose={() =>
                openComposeFinishedPost({
                  sourceModule: "manual",
                  preselectedUrls: activeCoverUrl ? [activeCoverUrl] : [],
                })
              }
              onOpenPhotoStudio={() => setActiveTab("photos")}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          </div>

          <div hidden={activeTab !== "drafts"}>
            <DraftLibrary
              drafts={drafts}
              photos={photos}
              hasActiveApiKey={settings.hasActiveApiKey}
              focusedDraftId={focusedDraftId}
              onDraftsChanged={setDrafts}
              onComposeFinishedPost={openComposeFinishedPost}
              onMissingApiKey={handleMissingApiKey}
              onNotify={notify}
            />
          </div>
        </div>
      </main>

      {/* Dialogs */}
      <ComposeFinishedPostDialog
        open={composeDialogOpen}
        seed={composeSeed}
        photos={photos}
        drafts={drafts}
        onClose={() => setComposeDialogOpen(false)}
        onPhotosChanged={setPhotos}
        onSaved={(created) => {
          setFinishedPosts((prev) => [created, ...prev]);
          setFocusedFinishedPostId(created.id);
          setActiveTab("finished");
          notify("已合成小红书成品文案并保存至「成品文案」");
        }}
        onOpenPhotoStudio={() => setActiveTab("photos")}
        onNotify={notify}
      />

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
          <Sparkles size={14} />
          <span>{toastMessage}</span>
        </div>
      ) : null}
    </div>
  );
}
