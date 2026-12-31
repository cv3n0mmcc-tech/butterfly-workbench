import { getAIEngine } from "@/lib/ai";
import { getDb } from "@/lib/db";
import { ensureHotspotScheduler } from "@/lib/hotspots";
import { WorkbenchApp } from "@/components/WorkbenchApp";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  ensureHotspotScheduler({ db, ai: getAIEngine() });

  const today = new Date().toISOString().slice(0, 10);
  const initialData = {
    today,
    todayAutoCount: db.countHotspotsForDate(today),
    settings: db.getPublicSettings(),
    photos: db.listPhotos(),
    questions: db.listQuestions(),
    hotspots: db.listHotspots(),
    drafts: db.listDrafts(),
    finishedPosts: db.listFinishedPosts(),
    chatSessions: db.listChatSessions(),
  };

  return <WorkbenchApp initialData={initialData} />;
}
