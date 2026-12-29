import { NextResponse } from "next/server";
import { getAIEngine, resolveAIConfig } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import type { AppSettings } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const patch = ((await req.json().catch(() => ({}))) ||
      {}) as Partial<AppSettings>;
    const current = getDb().getSettings();

    const merged: AppSettings = {
      ...current,
      ...patch,
      geminiApiKey:
        patch.geminiApiKey !== undefined && !patch.geminiApiKey.includes("••••")
          ? patch.geminiApiKey
          : current.geminiApiKey,
      openaiApiKey:
        patch.openaiApiKey !== undefined && !patch.openaiApiKey.includes("••••")
          ? patch.openaiApiKey
          : current.openaiApiKey,
    };

    const config = resolveAIConfig(merged);
    const result = await getAIEngine().testConnection(config);
    return NextResponse.json({ data: result });
  } catch (err) {
    return handleApiError(err);
  }
}
