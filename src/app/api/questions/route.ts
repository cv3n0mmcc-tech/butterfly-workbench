import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { type CreateQuestionInput, getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q") || undefined;
    return NextResponse.json({ data: getDb().listQuestions(q) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateQuestionInput;
    if (!body.questionText?.trim()) {
      throw new ValidationError("问题内容不能为空");
    }
    const created = getDb().createQuestion(body);
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as
      | { action: "reorder"; orderedIds: number[] }
      | { action: "reset" };
    const db = getDb();
    if (body.action === "reset") {
      return NextResponse.json({ data: db.resetDefaultQuestions() });
    }
    if (body.action === "reorder" && Array.isArray(body.orderedIds)) {
      return NextResponse.json({ data: db.reorderQuestions(body.orderedIds) });
    }
    throw new ValidationError("不支持的问题库批量操作");
  } catch (err) {
    return handleApiError(err);
  }
}
