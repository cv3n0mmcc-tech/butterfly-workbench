export type AIProviderType = "gemini" | "openai_compatible";

export interface AppSettings {
  aiProvider: AIProviderType;
  geminiApiKey: string;
  geminiVisionModel: string;
  geminiTextModel: string;
  geminiBaseUrl: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiVisionModel: string;
  openaiTextModel: string;
  dailyHotspotLimit: number;
  dailyScheduleTime: string;
  accountPersona: string;
}

export interface PublicAppSettings {
  aiProvider: AIProviderType;
  geminiApiKeyMasked: string;
  hasGeminiKey: boolean;
  hasEnvGeminiKey: boolean;
  geminiVisionModel: string;
  geminiTextModel: string;
  geminiBaseUrl: string;
  openaiBaseUrl: string;
  openaiApiKeyMasked: string;
  hasOpenaiKey: boolean;
  hasEnvOpenaiKey: boolean;
  openaiVisionModel: string;
  openaiTextModel: string;
  hasActiveApiKey: boolean;
  activeModelDisplay: string;
  dailyHotspotLimit: number;
  dailyScheduleTime: string;
  accountPersona: string;
}

export interface ProductProfile {
  id: number;
  name: string;
  categoryTag: string;
  priceRange: string;
  coreSellingPoints: string;
  targetAudience: string;
  complianceNote: string;
  isDefault: boolean;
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
  productId: number | null;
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
  linkedProductId: number | null;
  linkedHotspotId: number | null;
  currentPost: StructuredPostDraft | null;
  createdAt: string;
  updatedAt: string;
  messages?: ChatMessage[];
}

export type ComplianceCategory = "extreme_word" | "wildlife_risk" | "platform_ inducement";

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
