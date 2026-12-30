import { NextResponse } from "next/server";
import { buildAgentSystemInstruction } from "@/lib/ai";
import { handleApiError } from "@/lib/api-utils";
import { DEFAULT_AGENT_DEFINITION, getDb } from "@/lib/db";
import type { AgentDefinition } from "@/lib/types";

export async function GET() {
  try {
    const db = getDb();
    const settings = db.getPublicSettings();
    return NextResponse.json({
      data: {
        agentDefinition: settings.agentDefinition,
        defaultAgentDefinition: DEFAULT_AGENT_DEFINITION,
        compiledPromptPreview: buildAgentSystemInstruction(
          settings.agentDefinition,
          "（此处将自动注入当前模块的任务指令，如截图图文勾子拆解、卖货逻辑日报分析、灵感共创或实拍配图修图）"
        ),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as {
      reset?: boolean;
      agentDefinition?: Partial<AgentDefinition>;
    };
    const db = getDb();
    if (body.reset) {
      db.resetAgentDefinition();
    } else if (body.agentDefinition) {
      db.updateSettings({
        agentDefinition: body.agentDefinition as AgentDefinition,
      });
    }
    const pub = db.getPublicSettings();
    return NextResponse.json({
      data: {
        settings: pub,
        compiledPromptPreview: buildAgentSystemInstruction(
          pub.agentDefinition,
          "（此处将自动注入当前模块的任务指令）"
        ),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
