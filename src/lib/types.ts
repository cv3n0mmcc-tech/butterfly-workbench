export type AIProviderType = "gemini" | "openai_compatible";

export interface AgentDefinition {
  name: string;
  roleDefinition: string;
  audienceAndTone: string;
  creationRules: string;
  complianceGuardrails: string;
  customInstructions: string;
}

export interface AppSettings {
  aiProvider: AIProviderType;
  geminiApiKey: string;
  geminiVisionModel: string;
  geminiTextModel: string;
  geminiImageModel: string;
  geminiBaseUrl: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiVisionModel: string;
  openaiTextModel: string;
  openaiImageModel: string;
  dailyHotspotLimit: number;
  dailyScheduleTime: string;
  accountPersona: string;
  agentDefinition: AgentDefinition;
}

export interface PublicAppSettings {
  aiProvider: AIProviderType;
  geminiApiKeyMasked: string;
  hasGeminiKey: boolean;
  hasEnvGeminiKey: boolean;
  geminiVisionModel: string;
  geminiTextModel: string;
  geminiImageModel: string;
  geminiBaseUrl: string;
  openaiBaseUrl: string;
  openaiApiKeyMasked: string;
  hasOpenaiKey: boolean;
  hasEnvOpenaiKey: boolean;
  openaiVisionModel: string;
  openaiTextModel: string;
  openaiImageModel: string;
  hasActiveApiKey: boolean;
  activeModelDisplay: string;
  activeImageModelDisplay: string;
  dailyHotspotLimit: number;
  dailyScheduleTime: string;
  accountPersona: string;
  agentDefinition: AgentDefinition;
}

export interface ScreenshotHookBreakdown {
  extractedTitle: string;
  imageHook: string;
  titleHook: string;
  synergyLogic: string;
  reusableFormula: string;
}

export interface ImitatedTitleOption {
  title: string;
  angle: string;
  hookMatch: string;
}

export type PhotoAspectRatio = "keep" | "3:4" | "1:1" | "4:5" | "16:9";

export interface PhotoEditRecord {
  id: number;
  photoId: number;
  instruction: string;
  sourceUrl: string;
  resultUrl: string;
  modelUsed: string;
  aspectRatio: PhotoAspectRatio;
  aiNote: string;
  createdAt: string;
}

export interface PostPhoto {
  id: number;
  title: string;
  originalUrl: string;
  currentUrl: string;
  mimeType: string;
  notes: string;
  edits: PhotoEditRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface AnalysisQuestion {
  id: number;
  labelCode: string;
  questionText: string;
  promptHint: string;
  isEnabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface HotspotAnswer {
  questionId: number;
  labelCode: string;
  questionText: string;
  answer: string;
}

export interface RecommendedCopy {
  titles: string[];
  body: string;
  tags: string[];
  migrationNote: string;
  coverSuggestion?: string;
}

export type HotspotSourceType = "video" | "article" | "manual";

export interface HotspotItem {
  id: number;
  fetchDate: string;
  sourceType: HotspotSourceType;
  sourcePlatform: string;
  industryTag: string;
  promotedProduct: string;
  title: string;
  summaryOrContent: string;
  originalUrl: string;
  coverImageUrl: string;
  engagementMetric: string;
  sellingFormula: string;
  answers: HotspotAnswer[];
  recommendedCopy: RecommendedCopy;
  createdAt: string;
}

export type DraftSourceModule = "screenshot" | "hotspot" | "chat" | "manual";
export type DraftStatus = "draft" | "ready" | "published";

export interface DraftPost {
  id: number;
  sourceModule: DraftSourceModule;
  sourceRefId: number | null;
  selectedTitle: string;
  alternativeTitles: string[];
  body: string;
  tags: string[];
  coverSuggestion: string;
  referenceImages: string[];
  referenceAnalysis: string;
  status: DraftStatus;
  createdAt: string;
  updatedAt: string;
}

export type FinishedPostSource =
  | "screenshot"
  | "photos"
  | "hotspot"
  | "chat"
  | "draft"
  | "manual";

export type FinishedPostStatus = "ready" | "published";

export interface FinishedPostImage {
  url: string;
  photoId: number | null;
  label: string;
  isEdited: boolean;
}

export interface FinishedPost {
  id: number;
  sourceModule: FinishedPostSource;
  sourceDraftId: number | null;
  title: string;
  body: string;
  tags: string[];
  images: FinishedPostImage[];
  publishStatus: FinishedPostStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StructuredPostDraft {
  title: string;
  altTitles: string[];
  body: string;
  tags: string[];
  coverSuggestion?: string;
}

export interface ChatMessage {
  id: number;
  sessionId: number;
  role: "user" | "assistant";
  content: string;
  images: string[];
  extractedPost: StructuredPostDraft | null;
  createdAt: string;
}

export interface ChatSession {
  id: number;
  title: string;
  linkedHotspotId: number | null;
  currentPost: StructuredPostDraft | null;
  createdAt: string;
  updatedAt: string;
  messages?: ChatMessage[];
}

export type ComplianceCategory =
  | "extreme_word"
  | "wildlife_risk"
  | "platform_inducement";

export interface ComplianceFinding {
  category: ComplianceCategory;
  severity: "high" | "medium";
  matchedText: string;
  reason: string;
  suggestion: string;
}

export interface ComplianceReport {
  isClean: boolean;
  hasCaptiveBredNote: boolean;
  findings: ComplianceFinding[];
  captiveBredSuggestion: string;
}
