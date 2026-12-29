import { NextResponse } from "next/server";
import { MissingApiKeyError } from "./ai";
import { ValidationError } from "./hotspots";
import { InvalidUploadError } from "./uploads";

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof MissingApiKeyError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 400 }
    );
  }
  if (err instanceof ValidationError || err instanceof InvalidUploadError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 400 }
    );
  }
  const message =
    err instanceof Error ? err.message : "服务器处理请求时发生未知错误";
  return NextResponse.json(
    { error: message, code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}
