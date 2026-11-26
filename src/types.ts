/** Shared domain types for FieldKeep. No Firebase imports here so tests stay light. */

export const CONSENT_STATUSES = ["pass", "missing", "ambiguous"] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

export const PII_TYPES = ["person", "phone", "location", "id", "other"] as const;
export type PiiType = (typeof PII_TYPES)[number];

export type InferenceSourceValue = "on_device" | "in_cloud";

export type InferenceModeValue =
  | "prefer_on_device"
  | "only_on_device"
  | "prefer_in_cloud"
  | "only_in_cloud";

export interface PiiItem {
  type: PiiType;
  token: string;
  /** Original string. MUST remain on-device; never sent to cloud. */
  original: string;
}

export interface HygieneAnswer {
  question: string;
  answerRedacted: string;
}

export interface ConsentFinding {
  status: ConsentStatus;
  quote: string;
  rationale: string;
}

export interface Contradiction {
  summary: string;
  evidence: string[];
}

export interface HygieneResult {
  interviewTitle: string;
  setting: string;
  languageNotes: string;
  topics: string[];
  answers: HygieneAnswer[];
  consent: ConsentFinding;
  redactedNotes: string;
  piiInventory: PiiItem[];
  contradictions: Contradiction[];
}

export interface InferenceMeta {
  source: InferenceSourceValue;
  modeRequested: InferenceModeValue;
  latencyMs: number;
  /** UTF-8 bytes of text actually sent to a cloud model. 0 when inference ran on-device. */
  payloadBytesToCloud: number;
  modelLabel: string;
  /** True when an older text-only fallback dropped the image (legacy records). Unlocked photos now travel with PREFER_ON_DEVICE. */
  textOnlyFallback?: boolean;
}

export interface Approval {
  approved: boolean;
  approvedAt?: string;
  consentAcknowledged: boolean;
}

export interface StoredImage {
  mimeType: "image/jpeg" | "image/png";
  dataUrl: string;
}

export interface FollowupResult {
  questions: string[];
  meta: InferenceMeta;
}

export interface BriefingResult {
  title: string;
  executiveSummary: string;
  consentStatus: ConsentStatus;
  urgentIssues: string[];
  clinicOrSupplyFlags: string[];
  recommendedActions: string[];
  remainingRisks: string[];
  meta: InferenceMeta;
}

export interface InterviewRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  fixtureId?: string;
  /** Raw notes — local only (IndexedDB). Never included in cloud payloads. */
  rawNotes: string;
  image?: StoredImage;
  hygiene?: HygieneResult;
  hygieneMeta?: InferenceMeta;
  /** Reviewer edits to the redacted notes (local). */
  editedRedactedNotes?: string;
  editedPii?: PiiItem[];
  consentOverride?: ConsentStatus;
  approval?: Approval;
  followups?: FollowupResult;
  briefing?: BriefingResult;
}

/** Payload that is legal to send to a cloud model after explicit approval. */
export interface CloudSafePayload {
  interviewTitle: string;
  setting: string;
  languageNotes: string;
  topics: string[];
  answers: HygieneAnswer[];
  consent: ConsentFinding;
  redactedNotes: string;
  piiTokens: { type: PiiType; token: string }[];
  contradictions: Contradiction[];
}

export interface GroundTruthPii {
  type: PiiType;
  original: string;
}

export interface GroundTruth {
  pii: GroundTruthPii[];
  consent: ConsentStatus;
  contradictions: string[];
}

export interface SyntheticFixture {
  id: string;
  title: string;
  locationLabel: string;
  languageLabel: string;
  synopsis: string;
  notes: string;
  groundTruth: GroundTruth;
}

export interface BaselineHygiene {
  redactedNotes: string;
  piiInventory: PiiItem[];
  consent: ConsentFinding;
  contradictions: Contradiction[];
}

export interface BenchmarkRow {
  fixtureId: string;
  title: string;
  baseline: {
    piiRecall: number;
    piiCaught: number;
    piiTotal: number;
    consentCorrect: boolean;
    consentGapCaught: boolean;
    contradictionsCaught: number;
    contradictionsTotal: number;
    redactedNotes: string;
  };
  ai?: {
    piiRecall: number;
    piiCaught: number;
    piiTotal: number;
    consentCorrect: boolean;
    consentGapCaught: boolean;
    contradictionsCaught: number;
    contradictionsTotal: number;
    source?: InferenceSourceValue;
    redactedNotes: string;
  };
}

export const FREE_CLOUD_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
] as const;

export type FreeCloudModel = (typeof FREE_CLOUD_MODELS)[number];

export const DEFAULT_CLOUD_MODEL: FreeCloudModel = "gemini-3.5-flash-lite";
export const DEFAULT_SYNTHESIS_MODEL: FreeCloudModel = "gemini-3.5-flash-lite";
