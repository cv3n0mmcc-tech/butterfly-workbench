import { describe, expect, it } from "vitest";
import {
  clearStoredState,
  formatXiaohongshuClipboard,
  readStoredState,
  shouldSubmitOnEnter,
  writeStoredState,
} from "@/lib/ui-helpers";

describe("UI interaction & Xiaohongshu formatting helpers", () => {
  it("guards Enter submission during Chinese IME composition (isComposing and keyCode 229) and Shift+Enter", () => {
    // Plain Enter -> submit
    expect(
      shouldSubmitOnEnter({
        key: "Enter",
        shiftKey: false,
        isComposing: false,
        keyCode: 13,
      })
    ).toBe(true);

    // Shift+Enter -> newline, do not submit
    expect(
      shouldSubmitOnEnter({
        key: "Enter",
        shiftKey: true,
        isComposing: false,
        keyCode: 13,
      })
    ).toBe(false);

    // Review Focus #5: Chinese Pinyin IME composition active
    expect(
      shouldSubmitOnEnter({
        key: "Enter",
        shiftKey: false,
        isComposing: true,
        keyCode: 13,
      })
    ).toBe(false);

    // Safari WebKit IME compositionend race (keyCode 229)
    expect(
      shouldSubmitOnEnter({
        key: "Enter",
        shiftKey: false,
        isComposing: false,
        keyCode: 229,
      })
    ).toBe(false);

    // Non-Enter keys
    expect(
      shouldSubmitOnEnter({
        key: "a",
        shiftKey: false,
      })
    ).toBe(false);
  });

  it("formats Xiaohongshu title, body, and hashtags cleanly without duplicate # prefixes", () => {
    const formatted = formatXiaohongshuClipboard({
      title: "把一片雨林的钴蓝色装进书房🦋",
      body: "清晨阳光落下来时太治愈了。\n（正规人工繁育非保护物种）",
      tags: ["蝴蝶标本", "#书房软装", "##小众生日礼物", "  "],
    });

    expect(formatted).toBe(
      [
        "把一片雨林的钴蓝色装进书房🦋",
        "",
        "清晨阳光落下来时太治愈了。\n（正规人工繁育非保护物种）",
        "",
        "#蝴蝶标本 #书房软装 #小众生日礼物",
      ].join("\n")
    );
  });

  it("persists, restores, clears, and safely handles malformed cached workspace state", () => {
    const map = new Map<string, string>();
    const memoryStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };

    const sample = {
      step: 2,
      title: "没有一滴蓝色颜料？阳光落下来它在发光✨",
      imageUrls: ["/api/uploads/shot1.png"],
    };

    expect(writeStoredState("wb:screenshot", sample, memoryStorage)).toBe(true);
    expect(
      readStoredState<typeof sample>("wb:screenshot", memoryStorage)
    ).toEqual(sample);

    // Malformed JSON returns null instead of throwing
    memoryStorage.setItem("wb:screenshot", "{broken-json");
    expect(readStoredState("wb:screenshot", memoryStorage)).toBeNull();

    clearStoredState("wb:screenshot", memoryStorage);
    expect(readStoredState("wb:screenshot", memoryStorage)).toBeNull();
  });
});

