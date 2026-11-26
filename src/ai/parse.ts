import { CONSENT_STATUSES, PII_TYPES, type ConsentStatus, type HygieneResult, type PiiItem, type PiiType } from "../types";

export function parseJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("The model did not return a JSON object.");
  }
  return JSON.parse(fenced.slice(start, end + 1));
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function asConsent(value: unknown): ConsentStatus {
  return CONSENT_STATUSES.includes(value as ConsentStatus) ? (value as ConsentStatus) : "ambiguous";
}

function asPiiType(value: unknown): PiiType {
  return PII_TYPES.includes(value as PiiType) ? (value as PiiType) : "other";
}

export function parseHygieneResult(text: string): HygieneResult {
  const raw = parseJsonObject(text) as Record<string, unknown>;
  const consentRaw = (raw.consent ?? {}) as Record<string, unknown>;
  const piiInventory: PiiItem[] = Array.isArray(raw.piiInventory)
    ? raw.piiInventory
        .map((row) => {
          const r = row as Record<string, unknown>;
          return {
            type: asPiiType(r.type),
            token: asString(r.token),
            original: asString(r.original),
          };
        })
        .filter((p) => p.token && p.original)
    : [];
  const answers = Array.isArray(raw.answers)
    ? raw.answers
        .map((row) => {
          const r = row as Record<string, unknown>;
          return { question: asString(r.question), answerRedacted: asString(r.answerRedacted) };
        })
        .filter((a) => a.question || a.answerRedacted)
    : [];
  const contradictions = Array.isArray(raw.contradictions)
    ? raw.contradictions
        .map((row) => {
          const r = row as Record<string, unknown>;
          return { summary: asString(r.summary), evidence: asStringArray(r.evidence) };
        })
        .filter((c) => c.summary)
    : [];

  return {
    interviewTitle: asString(raw.interviewTitle, "Untitled interview"),
    setting: asString(raw.setting),
    languageNotes: asString(raw.languageNotes),
    topics: asStringArray(raw.topics),
    answers,
    consent: {
      status: asConsent(consentRaw.status),
      quote: asString(consentRaw.quote),
      rationale: asString(consentRaw.rationale),
    },
    redactedNotes: asString(raw.redactedNotes),
    piiInventory,
    contradictions,
  };
}

export function parseQuestionList(text: string): string[] {
  const raw = parseJsonObject(text) as Record<string, unknown>;
  return asStringArray(raw.questions).filter(Boolean).slice(0, 6);
}

export function parseBriefingFields(text: string): {
  title: string;
  executiveSummary: string;
  consentStatus: ConsentStatus;
  urgentIssues: string[];
  clinicOrSupplyFlags: string[];
  recommendedActions: string[];
  remainingRisks: string[];
} {
  const raw = parseJsonObject(text) as Record<string, unknown>;
  return {
    title: asString(raw.title, "Supervisor briefing"),
    executiveSummary: asString(raw.executiveSummary),
    consentStatus: asConsent(raw.consentStatus),
    urgentIssues: asStringArray(raw.urgentIssues),
    clinicOrSupplyFlags: asStringArray(raw.clinicOrSupplyFlags),
    recommendedActions: asStringArray(raw.recommendedActions),
    remainingRisks: asStringArray(raw.remainingRisks),
  };
}
