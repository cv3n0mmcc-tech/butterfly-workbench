"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  Bot,
  ImagePlus,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { type ComposeFinishedPostSeed } from "./ComposeFinishedPostDialog";
import { type EditablePostValue, PostEditor } from "./PostEditor";
import { apiRequest, shouldSubmitOnEnter } from "@/lib/ui-helpers";
import type {
  AgentDefinition,
  ChatSession,
  DraftPost,
  HotspotItem,
  PostPhoto,
} from "@/lib/types";

interface InspirationChatProps {
  sessions: ChatSession[];
  photos: PostPhoto[];
  hotspots: HotspotItem[];
  hasActiveApiKey: boolean;
  agentDefinition: AgentDefinition;
  activeCoverUrl?: string;
  onSelectCoverUrl: (url: string) => void;
  onOpenAgentDefinition: () => void;
  preselectedHotspot: HotspotItem | null;
  onClearPreselectedHotspot: () => void;
  onSessionsChanged: (next: ChatSession[]) => void;
  onDraftSaved: (draft: DraftPost) => void;
  onComposeFinishedPost: (seed: ComposeFinishedPostSeed) => void;
  onMissingApiKey: () => void;
  onNotify: (msg: string) => void;
}

const STARTER_PROMPTS = [
  "我想写一篇“给书桌造一座1㎡自然博物角”的种草帖，帮我构思3个不俗气的切入点并出初稿",
  "快到纪念日了，想从“鲜花7天会谢，但蓝闪蝶能陪你很多年”的角度写一篇送礼爆款帖",
  "帮我把右侧草稿的第二段改得更有阳光光影画面感，语气清冷高级一点",
];

const EMPTY_POST: EditablePostValue = {
  title: "",
  altTitles: [],
  body: "",
  tags: ["蝴蝶标本", "自然美学"],
  coverSuggestion: "",
};

export function InspirationChat({
  sessions,
  photos,
  hotspots,
  hasActiveApiKey,
  agentDefinition,
  activeCoverUrl,
  onSelectCoverUrl,
  onOpenAgentDefinition,
  preselectedHotspot,
  onClearPreselectedHotspot,
  onSessionsChanged,
  onDraftSaved,
  onComposeFinishedPost,
  onMissingApiKey,
  onNotify,
}: InspirationChatProps) {
  const inputId = useId();
  const imgInputId = useId();
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [linkedHotspotId, setLinkedHotspotId] = useState<number | null>(null);
  const [inputText, setInputText] = useState("");
  const [attachedImages, setAttachedImages] = useState<string[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [sending, setSending] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [canvasPost, setCanvasPost] = useState<EditablePostValue>(EMPTY_POST);

  const loadSessionDetail = async (id: number) => {
    try {
      const detail = await apiRequest<ChatSession>(`/api/chat/sessions/${id}`);
      setActiveSession(detail);
      setLinkedHotspotId(detail.linkedHotspotId);
      setCanvasPost(
        detail.currentPost
          ? {
              title: detail.currentPost.title,
              altTitles: detail.currentPost.altTitles || [],
              body: detail.currentPost.body,
              tags: detail.currentPost.tags || [],
              coverSuggestion: detail.currentPost.coverSuggestion || "",
            }
          : EMPTY_POST
      );
    } catch (err) {
      onNotify((err as Error).message || "加载会话失败");
    }
  };

  const handleNewSession = async (hotspotToMount?: HotspotItem | null) => {
    try {
      const initialPost = hotspotToMount
        ? {
            title: hotspotToMount.recommendedCopy.titles[0] || "",
            altTitles: hotspotToMount.recommendedCopy.titles.slice(1),
            body: hotspotToMount.recommendedCopy.body || "",
            tags: hotspotToMount.recommendedCopy.tags || ["蝴蝶标本"],
            coverSuggestion: hotspotToMount.recommendedCopy.coverSuggestion || "",
          }
        : null;

      const created = await apiRequest<ChatSession>("/api/chat/sessions", {
        method: "POST",
        body: JSON.stringify({
          title: hotspotToMount
            ? `借鉴：${hotspotToMount.industryTag}`
            : "新的灵感构思",
          linkedHotspotId: hotspotToMount?.id ?? null,
          currentPost: initialPost,
        }),
      });
      const updatedList = [created, ...sessions];
      onSessionsChanged(updatedList);
      setActiveSession(created);
      setLinkedHotspotId(created.linkedHotspotId);
      setCanvasPost(initialPost || EMPTY_POST);
    } catch (err) {
      onNotify((err as Error).message || "新建对话失败");
    }
  };

  useEffect(() => {
    if (preselectedHotspot) {
      void handleNewSession(preselectedHotspot);
      onClearPreselectedHotspot();
    } else if (!activeSession && sessions.length > 0) {
      void loadSessionDetail(sessions[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedHotspot]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages?.length]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      files.slice(0, 3).forEach((f) => fd.append("files", f));
      const res = await apiRequest<{ files: Array<{ url: string }> }>(
        "/api/uploads",
        {
          method: "POST",
          body: fd,
        }
      );
      setAttachedImages((prev) =>
        [...prev, ...res.files.map((x) => x.url)].slice(0, 3)
      );
    } catch (err) {
      onNotify((err as Error).message || "上传图片失败");
    } finally {
      setUploadingImg(false);
      e.target.value = "";
    }
  };

  const handleSendMessage = async (customPrompt?: string) => {
    const content = (customPrompt ?? inputText).trim();
    if (!content || sending) return;
    if (!hasActiveApiKey) {
      onMissingApiKey();
      return;
    }

    setSending(true);
    try {
      let targetSession = activeSession;
      if (!targetSession) {
        targetSession = await apiRequest<ChatSession>("/api/chat/sessions", {
          method: "POST",
          body: JSON.stringify({
            title: content.slice(0, 20),
            linkedHotspotId,
          }),
        });
        onSessionsChanged([targetSession, ...sessions]);
      }

      const updated = await apiRequest<ChatSession>(
        `/api/chat/sessions/${targetSession.id}/messages`,
        {
          method: "POST",
          body: JSON.stringify({
            content,
            imageUrls: attachedImages,
            linkedHotspotId,
            currentPost:
              canvasPost.title || canvasPost.body ? canvasPost : null,
          }),
        }
      );

      setActiveSession(updated);
      if (updated.currentPost) {
        setCanvasPost({
          title: updated.currentPost.title,
          altTitles: updated.currentPost.altTitles || [],
          body: updated.currentPost.body,
          tags: updated.currentPost.tags || [],
          coverSuggestion: updated.currentPost.coverSuggestion || "",
        });
      }
      setInputText("");
      setAttachedImages([]);

      const latestSessions = await apiRequest<ChatSession[]>("/api/chat/sessions");
      onSessionsChanged(latestSessions);
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "MISSING_API_KEY") {
        onMissingApiKey();
      } else {
        onNotify(typed.message || "发送消息失败");
      }
    } finally {
      setSending(false);
    }
  };

  const handleCanvasEdit = (next: EditablePostValue) => {
    setCanvasPost(next);
    if (activeSession) {
      void apiRequest(`/api/chat/sessions/${activeSession.id}`, {
        method: "PATCH",
        body: JSON.stringify({ currentPost: next }),
      }).catch(() => {});
    }
  };

  const handleDeleteSession = async (id: number) => {
    try {
      await apiRequest(`/api/chat/sessions/${id}`, { method: "DELETE" });
      const remaining = sessions.filter((s) => s.id !== id);
      onSessionsChanged(remaining);
      if (activeSession?.id === id) {
        if (remaining.length > 0) {
          void loadSessionDetail(remaining[0].id);
        } else {
          setActiveSession(null);
          setCanvasPost(EMPTY_POST);
        }
      }
    } catch (err) {
      onNotify((err as Error).message || "删除对话失败");
    }
  };

  const handleSaveToDraftLibrary = async () => {
    if (!canvasPost.title.trim() && !canvasPost.body.trim()) {
      onNotify("右侧成稿画布还是空的，先在左侧和 Agent 聊聊您的构思吧");
      return;
    }
    setSavingDraft(true);
    try {
      const saved = await apiRequest<DraftPost>("/api/drafts", {
        method: "POST",
        body: JSON.stringify({
          sourceModule: "chat",
          sourceRefId: activeSession?.id ?? null,
          selectedTitle: canvasPost.title || "灵感共创草稿",
          alternativeTitles: canvasPost.altTitles,
          body: canvasPost.body,
          tags: canvasPost.tags,
          coverSuggestion: canvasPost.coverSuggestion || "",
          referenceImages: activeCoverUrl ? [activeCoverUrl] : [],
          status: "draft",
        }),
      });
      onDraftSaved(saved);
      onNotify("已将右侧共创成稿存入「草稿内容库」");
    } catch (err) {
      onNotify((err as Error).message || "存入草稿库失败");
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <div className="wb-split-chat">
      {/* Column 1: Session History */}
      <aside
        className="wb-card"
        aria-label="灵感会话列表"
        style={{ padding: "0.9rem", display: "flex", flexDirection: "column", gap: "0.65rem" }}
      >
        <button
          type="button"
          id="btn-new-chat-session"
          className="wb-btn wb-btn-primary wb-btn-sm"
          style={{ width: "100%" }}
          onClick={() => void handleNewSession(null)}
        >
          <Plus size={14} />
          新建灵感构思
        </button>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
          {sessions.length === 0 ? (
            <div className="wb-hint" style={{ textAlign: "center", paddingBlock: "1rem" }}>
              暂无历史会话，直接在右侧输入想法即可开启共创
            </div>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0.45rem 0.55rem",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor:
                    activeSession?.id === s.id
                      ? "var(--accent-forest-soft)"
                      : "transparent",
                  color:
                    activeSession?.id === s.id
                      ? "var(--accent-forest)"
                      : "var(--ink-secondary)",
                }}
              >
                <button
                  type="button"
                  onClick={() => void loadSessionDetail(s.id)}
                  style={{
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                    textAlign: "start",
                    fontSize: "0.825rem",
                    fontWeight: activeSession?.id === s.id ? 600 : 400,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                    gap: "0.35rem",
                  }}
                >
                  <MessageSquare size={13} style={{ flexShrink: 0 }} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                    {s.title}
                  </span>
                </button>
                <button
                  type="button"
                  className="wb-btn wb-btn-ghost wb-btn-sm"
                  style={{ padding: "0.15rem", minHeight: "22px" }}
                  onClick={() => void handleDeleteSession(s.id)}
                  aria-label={`删除会话 ${s.title}`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Column 2: Chat Dialogue */}
      <section className="wb-chat-panel" aria-label="AI 灵感对话框">
        {/* Agent Identity & Hotspot Context Bar */}
        <div
          style={{
            padding: "0.7rem 1rem",
            borderBlockEnd: "1px solid var(--border-hairline)",
            backgroundColor: "var(--bg-subtle)",
            display: "flex",
            gap: "0.55rem",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <button
            type="button"
            className="wb-pill wb-pill-forest"
            style={{ cursor: "pointer" }}
            onClick={onOpenAgentDefinition}
          >
            <Bot size={13} />
            <span>{agentDefinition.name}</span>
          </button>

          <select
            aria-label="借鉴跨界卖货逻辑"
            className="wb-select"
            style={{ width: "auto", maxWidth: "240px", paddingBlock: "0.28rem", fontSize: "0.8rem" }}
            value={linkedHotspotId ?? ""}
            onChange={(e) =>
              setLinkedHotspotId(e.target.value ? Number(e.target.value) : null)
            }
          >
            <option value="">🔥 不挂载热点逻辑（自由发挥）</option>
            {hotspots.map((h) => (
              <option key={h.id} value={h.id}>
                借鉴：{h.industryTag} · {h.promotedProduct}
              </option>
            ))}
          </select>
        </div>

        {/* Message Stream */}
        <div className="wb-chat-messages">
          {!activeSession?.messages || activeSession.messages.length === 0 ? (
            <div style={{ margin: "auto 0", textAlign: "center", paddingInline: "1rem" }}>
              <div
                style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "1.05rem",
                  fontWeight: 600,
                  marginBlockEnd: "0.4rem",
                }}
              >
                把您的零散灵感说出来，右侧同步生成小红书成稿
              </div>
              <p className="wb-hint" style={{ marginBlockEnd: "1rem" }}>
                当前由「{agentDefinition.name}」协作，可附自己拍摄的配图直接聊画面与构思。
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                {STARTER_PROMPTS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className="wb-title-chip"
                    onClick={() => void handleSendMessage(sp)}
                  >
                    <span>“{sp}”</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeSession.messages.map((m) => (
              <div
                key={m.id}
                className={`wb-msg ${
                  m.role === "user" ? "wb-msg-user" : "wb-msg-assistant"
                }`}
              >
                {m.images?.length ? (
                  <div
                    style={{
                      display: "flex",
                      gap: "0.35rem",
                      marginBlockEnd: "0.4rem",
                    }}
                  >
                    {m.images.map((url) => (
                      <img
                        key={url}
                        src={url}
                        alt="对话附图"
                        style={{
                          width: "56px",
                          height: "56px",
                          objectFit: "cover",
                          borderRadius: "6px",
                        }}
                      />
                    ))}
                  </div>
                ) : null}
                <div>{m.content}</div>
              </div>
            ))
          )}
          {sending ? (
            <div className="wb-msg wb-msg-assistant" style={{ color: "var(--ink-muted)" }}>
              Agent 正在构思并同步更新右侧小红书帖子...
            </div>
          ) : null}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <form
          className="wb-chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSendMessage();
          }}
        >
          {attachedImages.length > 0 ? (
            <div style={{ display: "flex", gap: "0.4rem", marginBlockEnd: "0.45rem", flexWrap: "wrap" }}>
              {attachedImages.map((url) => (
                <span key={url} className="wb-pill">
                  <img
                    src={url}
                    alt="已附图"
                    style={{ width: "16px", height: "16px", objectFit: "cover", borderRadius: "3px" }}
                  />
                  已附配图
                  <button
                    type="button"
                    onClick={() =>
                      setAttachedImages((prev) => prev.filter((u) => u !== url))
                    }
                    style={{ border: "none", background: "transparent", cursor: "pointer" }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <label htmlFor={inputId} className="visually-hidden">
            输入您的构思想法
          </label>
          <textarea
            id={inputId}
            rows={3}
            className="wb-textarea"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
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
                void handleSendMessage();
              }
            }}
            placeholder="输出您的构思想法（按 Enter 发送，Shift+Enter 换行，支持中文输入法选词保护）..."
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.5rem",
              flexWrap: "wrap",
              marginBlockStart: "0.5rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
              <label
                htmlFor={imgInputId}
                className="wb-btn wb-btn-ghost wb-btn-sm"
                style={{ cursor: "pointer" }}
              >
                <ImagePlus size={14} />
                {uploadingImg ? "上传中..." : "上传实拍图"}
              </label>
              <input
                id={imgInputId}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                className="visually-hidden"
                onChange={handleImageUpload}
              />
              {photos.length > 0 ? (
                <select
                  aria-label="从我的配图库挂载"
                  className="wb-select"
                  style={{ width: "auto", minWidth: "172px", maxWidth: "210px", paddingBlock: "0.24rem", fontSize: "0.78rem" }}
                  value=""
                  onChange={(e) => {
                    const url = e.target.value;
                    if (url && !attachedImages.includes(url)) {
                      setAttachedImages((prev) => [...prev, url].slice(0, 3));
                    }
                  }}
                >
                  <option value="">+ 从我的配图库选图</option>
                  {photos.map((ph) => (
                    <option key={ph.id} value={ph.currentUrl}>
                      {ph.title}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <button
              type="submit"
              id="btn-send-inspiration-chat"
              className="wb-btn wb-btn-primary wb-btn-sm"
              disabled={sending || uploadingImg || !inputText.trim()}
            >
              <Send size={14} />
              发送并生成帖子
            </button>
          </div>
        </form>
      </section>

      {/* Column 3: Synchronized Live Post Editor */}
      <section aria-label="对话同步帖子成稿">
        <PostEditor
          value={canvasPost}
          onChange={handleCanvasEdit}
          hasActiveApiKey={hasActiveApiKey}
          previewImage={activeCoverUrl || photos[0]?.currentUrl}
          photos={photos}
          onSelectPreviewImage={onSelectCoverUrl}
          onSaveDraft={handleSaveToDraftLibrary}
          onComposeFinishedPost={() =>
            onComposeFinishedPost({
              sourceModule: "chat",
              title: canvasPost.title,
              body: canvasPost.body,
              tags: canvasPost.tags,
              preselectedUrls: activeCoverUrl
                ? [activeCoverUrl]
                : photos[0]
                ? [photos[0].currentUrl]
                : [],
            })
          }
          saving={savingDraft}
          onMissingApiKey={onMissingApiKey}
          onNotify={onNotify}
        />
      </section>
    </div>
  );
}
