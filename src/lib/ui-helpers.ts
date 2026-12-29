export interface EnterKeyLikeEvent {
  key: string;
  shiftKey: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

export function shouldSubmitOnEnter(event: EnterKeyLikeEvent): boolean {
  if (event.key !== "Enter" || event.shiftKey) {
    return false;
  }
  if (event.isComposing || event.keyCode === 229) {
    return false;
  }
  return true;
}

export function formatXiaohongshuClipboard(post: {
  title: string;
  body: string;
  tags: string[];
}): string {
  const cleanTitle = (post.title || "").trim();
  const cleanBody = (post.body || "").trim();
  const cleanTags = (post.tags || [])
    .map((t) => t.replace(/^#+/, "").trim())
    .filter(Boolean)
    .map((t) => `#${t}`);

  const blocks: string[] = [];
  if (cleanTitle) blocks.push(cleanTitle);
  if (cleanBody) blocks.push(cleanBody);
  if (cleanTags.length > 0) blocks.push(cleanTags.join(" "));

  return blocks.join("\n\n");
}

export async function apiRequest<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });

  const payload = (await res.json().catch(() => ({}))) as {
    data?: T;
    error?: string;
    code?: string;
  };

  if (!res.ok) {
    const err = new Error(payload.error || `请求失败 (${res.status})`) as Error & {
      code?: string;
    };
    err.code = payload.code;
    throw err;
  }

  return payload.data as T;
}
