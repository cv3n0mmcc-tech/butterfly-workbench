import { NextResponse } from "next/server";
import { getAIEngine } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { ensureHotspotScheduler } from "@/lib/hotspots";

export async function GET() {
  try {
    const db = getDb();
    ensureHotspotScheduler({ db, ai: getAIEngine() });

    const today = new Date().toISOString().slice(0, 10);
    const settings = db.getPublicSettings();
    const photos = db.listPhotos();
    const questions = db.listQuestions();
    const hotspots = db.listHotspots();
    const drafts = db.listDrafts();
    const finishedPosts = db.listFinishedPosts();
    const chatSessions = db.listChatSessions();
    const todayAutoCount = db.countHotspotsForDate(today);

    return NextResponse.json({
      data: {
        today,
        todayAutoCount,
        settings,
        photos,
        questions,
        hotspots,
        drafts,
        finishedPosts,
        chatSessions,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
