# Butterfly Specimen Xiaohongshu AI Workbench (蝶语工作台) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a minimalist, full-stack Xiaohongshu content workbench for selling butterfly specimens, supporting multimodal screenshot imitation with inline editing, daily quantitative cross-industry product selling-logic teardowns with a customizable question bank, and an AI inspiration co-creation chat workspace.

**Architecture:** A standalone Next.js (App Router, TypeScript) application backed by an embedded `better-sqlite3` database (`./data/workbench.db`), local image upload storage (`./data/uploads/`), an in-process scheduler + catch-up pipeline for non-entertainment product hotspot collection, a dual-protocol AI adapter (`@google/genai` Interactions API default with `gemini-helium`, plus arbitrary OpenAI-compatible vision/text endpoints), and a Vanilla CSS Botanical-Editorial design system.

**Tech Stack:** Node.js 22, Next.js (App Router, TypeScript, Vanilla CSS), `better-sqlite3`, `@google/genai` (>= 3.8.0), `lucide-react`, `node-cron`, `vitest`.

**Spec:** `/home/antigravity/butterfly-workbench/docs/superpowers/specs/2026-12-28-butterfly-workbench-design.md`

## Global Constraints

- Default Gemini model MUST be `gemini-helium` via `@google/genai` (`>= 3.8.0`) `interactions.create`; never use deprecated `@google/generative-ai` or `gemini-2.5-*` / `gemini-2.0-*` / `gemini-1.5-*` (auto-substitute deprecated Gemini IDs with `gemini-helium`).
- Styling MUST use Vanilla CSS (`src/app/globals.css` with `@layer base, theme, components, utilities;`), NOT TailwindCSS.
- API keys returned to the browser MUST be masked (e.g., `AIza••••8k2P`); never expose raw secrets in GET responses or logs.
- Without an active API key, all pages, pre-seeded demo data, and CRUD flows (products, questions, drafts, manual settings) MUST work without crashing; AI action endpoints return HTTP `400` with `{ code: "MISSING_API_KEY", error: "..." }` so the UI can guide the user to Settings.
- Daily hotspot collection MUST filter out generic entertainment (gaming, anime, celebrity gossip, politics) at both source-selection and AI-screening layers, focusing strictly on product-backed selling logic across industries.
- Modals MUST use native `<dialog closedby="any">` opened with `.showModal()` plus backdrop click-outside fallback and scroll containment; chat inputs MUST guard `Enter` submission against IME composition (`isComposing || keyCode === 229`).

## Review Focus

1. **Updating non-key settings when API keys are masked or blank in UI payload:** Submitting `{ dailyHotspotLimit: 8, geminiApiKey: "AIza••••8k2P" }` or omitting the key field must keep the previously stored real API key intact instead of overwriting it with a mask string. (Tested in Task 1)
2. **Third-party OpenAI-compatible LLMs wrapping JSON output in Markdown fences or prose:** `extractJsonObject` must cleanly parse ```` ```json { ... } ``` ```` and leading/trailing text without failing JSON parse, and deprecated Gemini model names (`gemini-2.0-flash`) must auto-upgrade to `gemini-helium`. (Tested in Task 2)
3. **Disabling all custom analysis questions before running hotspot teardown:** When zero questions are enabled in `analysis_questions`, `analyzeHotspotSellingLogic` / pipeline must reject with a clear user-facing error (`请至少启用 1 个拆解问题`) rather than sending an empty question list or crashing. (Tested in Task 3)
4. **Path traversal or non-image upload in `/api/uploads`:** Filenames containing `..`, `/`, or disallowed extensions/MIME types (`.html`, `.svg` script payloads, files > 10MB) must be rejected before reading or writing disk. (Tested in Task 4)
5. **Chinese IME Pinyin composition `Enter` key press in AI Chat:** Pressing `Enter` while `isComposing === true` or `keyCode === 229` must not submit the half-composed Pinyin string, while plain `Enter` submits and `Shift+Enter` inserts a newline. (Tested in Task 5)

---

### File Map

- `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts` — Next.js + Vitest setup (Vanilla CSS, `better-sqlite3` external server package).
- `src/lib/types.ts` — All domain TypeScript interfaces (`AppSettings`, `PublicAppSettings`, `ProductProfile`, `AnalysisQuestion`, `HotspotItem`, `DraftPost`, `ChatSession`, `ChatMessage`, `ComplianceReport`).
- `src/lib/db.ts` — SQLite initialization, schema creation, initial seed data, secret masking, and CRUD repositories.
- `src/lib/compliance.ts` — Xiaohongshu extreme-word & wildlife-specimen compliance scanner with actionable suggestions.
- `src/lib/ai.ts` — Dual-provider AI adapter (`gemini` via `@google/genai` Interactions API + `openai_compatible` via `/chat/completions`), resilient JSON extraction, screenshot imitation, partial rewrite, hotspot anti-entertainment filter, custom-question teardown, and multi-turn inspiration chat.
- `src/lib/hotspots.ts` — Bilibili product-partition & RSS commercial-product feed collectors, deduplication, 2-stage quantitative daily pipeline, and `node-cron` daily scheduler.
- `src/lib/uploads.ts` — Validated local image storage (`./data/uploads`) and safe path resolution.
- `src/lib/ui-helpers.ts` — Client-safe formatting helpers (Xiaohongshu clipboard formatter, IME Enter guard, dialog light-dismiss helper).
- `src/app/api/...` — REST API routes for `settings`, `settings/test`, `products`, `questions`, `uploads`, `screenshot/generate`, `hotspots`, `hotspots/fetch`, `hotspots/[id]`, `hotspots/[id]/reanalyze`, `drafts`, `drafts/rewrite`, `chat/sessions`.
- `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx` — Botanical-Editorial Minimalist design system and workbench shell.
- `src/components/` — `WorkbenchApp.tsx`, `PostEditor.tsx`, `ScreenshotStudio.tsx`, `HotspotDigest.tsx`, `InspirationChat.tsx`, `DraftLibrary.tsx`, `QuestionBankDialog.tsx`, `ProductPersonaDialog.tsx`, `SettingsDialog.tsx`, `ManualHotspotDialog.tsx`, `NativeDialog.tsx`.

---

### Task 1: Project Foundation, SQLite Repository & Compliance Scanner

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.gitignore`
- Create: `src/lib/types.ts`
- Create: `src/lib/db.ts`
- Create: `src/lib/compliance.ts`
- Test: `tests/db-and-compliance.test.ts`

**Interfaces:**
- Consumes: none (foundation task)
- Produces:
  - `createWorkbenchDb(dbPath?: string): WorkbenchDb` and singleton `getDb(): WorkbenchDb` in `src/lib/db.ts`
  - Repository methods on `WorkbenchDb`: `getSettings()`, `getPublicSettings()`, `updateSettings(patch)`, `listProducts()`, `createProduct(input)`, `updateProduct(id, patch)`, `deleteProduct(id)`, `listQuestions(query?)`, `createQuestion(input)`, `updateQuestion(id, patch)`, `deleteQuestion(id)`, `reorderQuestions(orderedIds)`, `resetDefaultQuestions()`, `listHotspots(filter?)`, `getHotspot(id)`, `createHotspot(input)`, `updateHotspotAnalysis(id, patch)`, `deleteHotspot(id)`, `countHotspotsForDate(date)`, `listDrafts(filter?)`, `getDraft(id)`, `createDraft(input)`, `updateDraft(id, patch)`, `deleteDraft(id)`, `listChatSessions()`, `getChatSession(id)`, `createChatSession(input)`, `appendChatMessage(input)`, `updateChatSessionPost(id, post)`, `deleteChatSession(id)`
  - `scanCompliance(text: string, productComplianceNote?: string): ComplianceReport` in `src/lib/compliance.ts`

- [ ] **Step 1: Scaffold Next.js (App Router, TypeScript, Vanilla CSS) + install dependencies (`better-sqlite3`, `@google/genai`, `lucide-react`, `node-cron`, `vitest`, `@types/better-sqlite3`, `@types/node-cron`)**
  Initialize git repo (`main` + feature branch `feat/butterfly-workbench`), configure `next.config.ts` with `serverExternalPackages: ['better-sqlite3']`, and configure `vitest.config.ts` with `@/*` path alias.

- [ ] **Step 2: Write the failing test `tests/db-and-compliance.test.ts`**
  Assert:
  1. Fresh SQLite DB seeds default `gemini` / `gemini-helium`, `dailyHotspotLimit === 5`, 3 butterfly specimen products, default `a/b/c` questions, and initial showcase hotspots.
  2. `getPublicSettings()` masks `geminiApiKey: "AIzaSyTestSecretKey12345"` into `"AIza••••2345"` and `updateSettings({ dailyHotspotLimit: 8, geminiApiKey: "AIza••••2345" })` preserves `"AIzaSyTestSecretKey12345"` untouched (Review Focus #1).
  3. Full CRUD, search query, toggle `isEnabled`, reorder, and `resetDefaultQuestions()` work on `analysis_questions`.
  4. `scanCompliance("全网最低价！纯正野生捕捉稀有蝴蝶标本")` flags extreme claim `"全网最低"`, wildlife risk `"野生捕捉"`, and missing captive-bred declaration; whereas `"周末给书房添了一幅蓝闪蝶实木标本框（人工繁育非保护物种）"` passes with 0 blocking warnings.

- [ ] **Step 3: Run test to verify RED**
  Run: `pnpm test tests/db-and-compliance.test.ts`
  Expected: FAIL (missing `src/lib/db` and `src/lib/compliance`).

- [ ] **Step 4: Implement `src/lib/types.ts`, `src/lib/db.ts`, and `src/lib/compliance.ts`**
  Use WAL mode, parameterized SQL statements, masked-value detection (`value.includes('••••')` or undefined leaves stored secret intact; explicit `""` clears it), and context-aware Chinese regex matching in `compliance.ts` (ignoring benign words like `最近`, `最后`, `最初` while catching `最便宜`, `第一品牌`, `全网最低`, `100%`, `国家级`, `野生捕捉`, `国家保护动物`).

- [ ] **Step 5: Run test to verify GREEN and commit**
  Run: `pnpm test tests/db-and-compliance.test.ts`
  Expected: PASS (all assertions green).
  Commit: `feat: add sqlite repository, seed data, and compliance scanner`

---

### Task 2: Dual-Protocol AI Engine (Gemini Default + OpenAI-Compatible Adapter)

**Files:**
- Create: `src/lib/ai.ts`
- Test: `tests/ai.test.ts`

**Interfaces:**
- Consumes: `AppSettings`, `ProductProfile`, `AnalysisQuestion`, `HotspotItem`, `DraftPost`, `ChatMessage`, `StructuredPostDraft` from `src/lib/types.ts`
- Produces in `src/lib/ai.ts`:
  - `class MissingApiKeyError extends Error` (`code = 'MISSING_API_KEY'`)
  - `normalizeGeminiModel(model?: string): string` (maps empty or deprecated `gemini-2.5-*` / `gemini-2.0-*` / `gemini-1.5-*` to `'gemini-helium'`)
  - `resolveAIConfig(settings: AppSettings, env?: NodeJS.ProcessEnv): ResolvedAIConfig`
  - `extractJsonObject<T>(raw: string): T`
  - `createAIEngine(deps?: { geminiCall?: GeminiCaller; fetchFn?: typeof fetch })` returning:
    - `testConnection(config: ResolvedAIConfig): Promise<{ ok: boolean; model: string; reply: string }>`
    - `generateFromScreenshots(params): Promise<ScreenshotGenerationResult>`
    - `rewriteDraft(params): Promise<{ titles?: string[]; rewrittenText: string }>`
    - `filterProductHotspotCandidates(params): Promise<FilteredCandidateSelection[]>`
    - `analyzeHotspotSellingLogic(params): Promise<HotspotAIAnalysisResult>`
    - `chatInspirationTurn(params): Promise<{ reply: string; updatedPost: StructuredPostDraft | null }>`

- [ ] **Step 1: Write the failing test `tests/ai.test.ts`**
  Assert:
  1. `normalizeGeminiModel('gemini-2.0-flash')` and `normalizeGeminiModel('gemini-1.5-pro')` return `'gemini-helium'`, while `'gemini-4-neon'` stays `'gemini-4-neon'` (Review Focus #2).
  2. `resolveAIConfig` falls back to `env.GEMINI_API_KEY` when UI key is empty, and throws `MissingApiKeyError` when neither UI key nor env var is set.
  3. `extractJsonObject` parses raw JSON, ```` ```json\n{"titles":["A"]}\n``` ````, and JSON preceded/followed by Chinese prose (Review Focus #2).
  4. `generateFromScreenshots` constructs multimodal inline image parts (`{ type: "image", data, mime_type }`) in Gemini mode and `image_url` data URIs in `openai_compatible` mode, embedding butterfly specimen product details & compliance instructions, and returns 4 structured titles + body + tags + cover suggestion + reference teardown.
  5. `chatInspirationTurn` parses both conversational reply and structured post draft updates cleanly.

- [ ] **Step 2: Run test to verify RED**
  Run: `pnpm test tests/ai.test.ts`
  Expected: FAIL (`Cannot find module '@/lib/ai'`).

- [ ] **Step 3: Implement `src/lib/ai.ts`**
  Use `@google/genai` `new GoogleGenAI({ apiKey, ...(baseUrl ? { httpOptions: { baseUrl } } : {}) })` and `ai.interactions.create({ model, system_instruction, input, response_format })` for Gemini mode, and standard `fetch(`${baseUrl}/chat/completions`)` for OpenAI-compatible mode, with specialized prompts tailored to Xiaohongshu Butterfly Specimen aesthetic copywriting and cross-industry selling-logic teardown.

- [ ] **Step 4: Run tests to verify GREEN and commit**
  Run: `pnpm test`
  Expected: PASS (`db-and-compliance` + `ai` suites green).
  Commit: `feat: implement dual-protocol AI adapter with gemini-helium default`

---

### Task 3: Cross-Industry Product Hotspot Collector, Anti-Entertainment Filter & Pipeline

**Files:**
- Create: `src/lib/hotspots.ts`
- Test: `tests/hotspots.test.ts`

**Interfaces:**
- Consumes: `WorkbenchDb` from `src/lib/db.ts`, `createAIEngine` / `AIEngine` from `src/lib/ai.ts`
- Produces in `src/lib/hotspots.ts`:
  - `collectRawCandidates(fetchFn?: typeof fetch): Promise<RawHotspotCandidate[]>`
  - `parseRssItems(xml: string, sourcePlatform: string): RawHotspotCandidate[]`
  - `runHotspotFetchPipeline(opts: { db: WorkbenchDb; ai: AIEngine; fetchFn?: typeof fetch; targetDate?: string; forceExtraCount?: number }): Promise<{ added: HotspotItem[]; skippedReason?: string }>`
  - `analyzeManualHotspot(opts: { db: WorkbenchDb; ai: AIEngine; input: ManualHotspotInput; targetDate?: string }): Promise<HotspotItem>`
  - `reanalyzeExistingHotspot(opts: { db: WorkbenchDb; ai: AIEngine; hotspotId: number }): Promise<HotspotItem>`
  - `ensureHotspotScheduler(opts: { db: WorkbenchDb; ai: AIEngine }): void`

- [ ] **Step 1: Write the failing test `tests/hotspots.test.ts`**
  Assert:
  1. `collectRawCandidates` parses Bilibili lifestyle/fashion/tech JSON rankings + RSS XML feeds, physically dropping entertainment partitions (`手机游戏`, `鬼畜`, `明星八卦`) and deduplicating URLs.
  2. `runHotspotFetchPipeline` respects `dailyHotspotLimit` (e.g. if limit is 3 and today already has 1 item, fetches and analyzes only `3 - 1 = 2` new product-backed items), rejects entertainment items flagged by `ai.filterProductHotspotCandidates`, and persists answers for all enabled custom questions + butterfly specimen migration copy.
  3. When all questions in `analysis_questions` are disabled (`isEnabled: false`), `runHotspotFetchPipeline` and `reanalyzeExistingHotspot` throw a `ValidationError` with `"请至少启用 1 个拆解问题"` (Review Focus #3).
  4. `reanalyzeExistingHotspot` updates an existing hotspot's `answers` after the user adds a 4th custom question (`d. 评论区最关心的顾虑是什么？`).

- [ ] **Step 2: Run test to verify RED**
  Run: `pnpm test tests/hotspots.test.ts`
  Expected: FAIL (`Cannot find module '@/lib/hotspots'`).

- [ ] **Step 3: Implement `src/lib/hotspots.ts`**
  Implement Bilibili partition collector (`rid` 155, 160, 188 with timeout + User-Agent), lightweight dependency-free RSS `<item>` CDATA/entity parser for Bing Product Marketing RSS / 36kr / sspai, fallback curated cross-industry product candidates if offline/rate-limited, 2-stage AI filtering & question-bank teardown, manual case analyzer, re-analyzer, and singleton `node-cron` daily check.

- [ ] **Step 4: Run tests to verify GREEN and commit**
  Run: `pnpm test`
  Expected: PASS (all 3 test suites green).
  Commit: `feat: add cross-industry product hotspot collector and teardown pipeline`

---

### Task 4: Secure Image Uploads & Full-Stack Next.js API Routes

**Files:**
- Create: `src/lib/uploads.ts`
- Create: `src/app/api/uploads/route.ts`, `src/app/api/uploads/[filename]/route.ts`
- Create: `src/app/api/settings/route.ts`, `src/app/api/settings/test/route.ts`
- Create: `src/app/api/products/route.ts`, `src/app/api/products/[id]/route.ts`
- Create: `src/app/api/questions/route.ts`, `src/app/api/questions/[id]/route.ts`
- Create: `src/app/api/screenshot/generate/route.ts`
- Create: `src/app/api/hotspots/route.ts`, `src/app/api/hotspots/fetch/route.ts`, `src/app/api/hotspots/[id]/route.ts`, `src/app/api/hotspots/[id]/reanalyze/route.ts`
- Create: `src/app/api/drafts/route.ts`, `src/app/api/drafts/[id]/route.ts`, `src/app/api/drafts/rewrite/route.ts`
- Create: `src/app/api/chat/sessions/route.ts`, `src/app/api/chat/sessions/[id]/route.ts`, `src/app/api/chat/sessions/[id]/messages/route.ts`
- Test: `tests/uploads-and-api.test.ts`

**Interfaces:**
- Consumes: `getDb` (`src/lib/db.ts`), `scanCompliance` (`src/lib/compliance.ts`), `createAIEngine` / `resolveAIConfig` (`src/lib/ai.ts`), hotspot functions (`src/lib/hotspots.ts`)
- Produces:
  - `saveImageBuffer({ buffer, mimeType, originalName, uploadDir? }): StoredUpload` & `readUploadedImage(filename, uploadDir?): { buffer: Buffer; mimeType: string; base64: string }` in `src/lib/uploads.ts`
  - JSON REST endpoints under `/api/*` returning consistent `{ data }` or `{ error, code? }` responses.

- [ ] **Step 1: Write the failing test `tests/uploads-and-api.test.ts`**
  Assert:
  1. `saveImageBuffer` accepts PNG/JPEG/WebP <= 10MB and rejects `.html` / `text/html`, `.svg`, and > 10MB payloads.
  2. `readUploadedImage('../workbench.db')` and `readUploadedImage('..\\secret')` throw `InvalidUploadError` preventing path traversal (Review Focus #4).
  3. API route handlers for `/api/settings`, `/api/questions`, `/api/products`, `/api/drafts`, and `/api/chat/sessions` return expected HTTP status codes, mask API keys on GET, and return `400` `{ code: 'MISSING_API_KEY' }` when invoking `/api/screenshot/generate` without a configured key.

- [ ] **Step 2: Run test to verify RED**
  Run: `pnpm test tests/uploads-and-api.test.ts`
  Expected: FAIL (`Cannot find module '@/lib/uploads'`).

- [ ] **Step 3: Implement `src/lib/uploads.ts` and all `/api/*` Next.js Route Handlers**
  Ensure strict filename regex `/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/`, clean error handling mapping `MissingApiKeyError` -> 400 `MISSING_API_KEY` and validation errors -> 400, and trigger `ensureHotspotScheduler` softly on server bootstrap.

- [ ] **Step 4: Run tests to verify GREEN and commit**
  Run: `pnpm test`
  Expected: PASS (all 4 test suites green).
  Commit: `feat: add validated image upload storage and REST API routes`

---

### Task 5: Botanical-Editorial Design System, UI Helpers & Workbench Components

**Files:**
- Create: `src/lib/ui-helpers.ts`
- Create: `public/images/morpho-emblem.png`, `public/images/sample-xhs-card.png` (generated via `generate_image`)
- Modify/Create: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`
- Create: `src/components/NativeDialog.tsx`, `src/components/PostEditor.tsx`, `src/components/ScreenshotStudio.tsx`, `src/components/HotspotDigest.tsx`, `src/components/QuestionBankDialog.tsx`, `src/components/ManualHotspotDialog.tsx`, `src/components/InspirationChat.tsx`, `src/components/DraftLibrary.tsx`, `src/components/ProductPersonaDialog.tsx`, `src/components/SettingsDialog.tsx`, `src/components/WorkbenchApp.tsx`
- Test: `tests/ui-helpers.test.ts`

**Interfaces:**
- Consumes: `/api/*` REST endpoints (Task 4), `src/lib/types.ts` (Task 1), `scanCompliance` (`src/lib/compliance.ts`)
- Produces:
  - `shouldSubmitOnEnter(event: { key: string; shiftKey: boolean; isComposing?: boolean; keyCode?: number }): boolean` & `formatXiaohongshuClipboard(post: { title: string; body: string; tags: string[] }): string` in `src/lib/ui-helpers.ts`
  - Complete interactive Workbench UI at `/`

- [ ] **Step 1: Write the failing test `tests/ui-helpers.test.ts`**
  Assert:
  1. `shouldSubmitOnEnter` returns `false` when `isComposing: true` or `keyCode: 229` (Chinese IME Pinyin composition — Review Focus #5), `false` on `Shift+Enter`, and `true` on plain `Enter`.
  2. `formatXiaohongshuClipboard` formats title, blank-line-preserved body, and `#tag` hashtags cleanly without double-`##` prefixes.

- [ ] **Step 2: Run test to verify RED**
  Run: `pnpm test tests/ui-helpers.test.ts`
  Expected: FAIL (`Cannot find module '@/lib/ui-helpers'`).

- [ ] **Step 3: Implement `src/lib/ui-helpers.ts`, generate bespoke specimen visual assets, author `src/app/globals.css` (Vanilla CSS `@layer` design system), and build all React workbench components**
  - Apply Modern Web Guidance rules: native `<dialog closedby="any">` with `showModal()`, `overscroll-behavior: contain`, pointer-coordinate outside-click fallback, explicit `<label htmlFor>` associations, `type="button"` on non-submit controls, visible `:focus-visible` outlines, single `<h1>`, and IME-safe chat Enter handling.
  - Ensure seamless cross-module workflows:
    - Module 1: Upload/paste 1–6 screenshots -> select Butterfly Specimen product -> AI generate -> edit inline in `PostEditor` (4 title options, selection AI rewrite, mobile preview toggle, live compliance pills, 1-click copy, save to Drafts).
    - Module 2: Daily quota stepper + "立即获取今日热点" + "手动录入爆款案例" + "管理拆解问题库" (full add/edit/delete/search/toggle/sort/reset) + date/industry/keyword search + expandable cards with `a/b/c` answers, "按最新问题重拆", Butterfly Specimen migration copy, "送去草稿编辑器精修", and "带入灵感对话".
    - Module 3: Session sidebar + left chat (attach Butterfly Product & Hotspot Selling-Logic pills, upload reference image, quick inspiration chips, IME-safe input) + right live synchronized `PostEditor` canvas.
    - Unified Draft Library + Product/Persona Manager + AI API Settings (Gemini & OpenAI-compatible protocol switcher, model presets & custom input, 1-click connection test, auto-prompt if an AI button is clicked before configuring a key).

- [ ] **Step 4: Run full test suite AND production build verification, then commit**
  Run: `pnpm test && pnpm build`
  Expected: All 5 Vitest test files PASS and `next build` exits `0` with zero TypeScript or compilation errors.
  Commit: `feat: build botanical-editorial workbench UI across all three modules`
