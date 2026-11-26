import type {
  CloudSafePayload,
  ConsentStatus,
  InterviewRecord,
} from "../types";
import { assertNoRawLeak } from "./leak";

export class CloudGateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CloudGateError";
  }
}

export function effectiveRedactedNotes(record: InterviewRecord): string {
  return record.editedRedactedNotes ?? record.hygiene?.redactedNotes ?? "";
}

export function effectiveConsentStatus(record: InterviewRecord): ConsentStatus | undefined {
  return record.consentOverride ?? record.hygiene?.consent.status;
}

export function toCloudSafePayload(record: InterviewRecord): CloudSafePayload {
  if (!record.hygiene) {
    throw new CloudGateError("No redacted record exists yet. Run on-device hygiene first.");
  }
  const hygiene = record.hygiene;
  const pii = record.editedPii ?? hygiene.piiInventory;
  const consentStatus = effectiveConsentStatus(record) ?? hygiene.consent.status;
  const redactedNotes = effectiveRedactedNotes(record);

  return {
    interviewTitle: hygiene.interviewTitle,
    setting: hygiene.setting,
    languageNotes: hygiene.languageNotes,
    topics: [...hygiene.topics],
    answers: hygiene.answers.map((a) => ({
      question: a.question,
      answerRedacted: a.answerRedacted,
    })),
    consent: {
      status: consentStatus,
      quote: hygiene.consent.quote,
      rationale: hygiene.consent.rationale,
    },
    redactedNotes,
    piiTokens: pii.map(({ type, token }) => ({ type, token })),
    contradictions: hygiene.contradictions.map((c) => ({
      summary: c.summary,
      evidence: [...c.evidence],
    })),
  };
}

/**
 * Hard gate: raw notes and PII originals cannot be passed to cloud functions.
 * Approval must be explicit. Consent gaps must be acknowledged.
 */
export function assertApprovedForCloud(record: InterviewRecord): CloudSafePayload {
  if (!record.hygiene) {
    throw new CloudGateError("No redacted record exists yet. Run on-device hygiene first.");
  }
  if (!record.approval?.approved) {
    throw new CloudGateError(
      "Cloud briefing is blocked until you tick “Approve redacted record for cloud briefing”.",
    );
  }
  const status = effectiveConsentStatus(record);
  if (status && status !== "pass" && !record.approval.consentAcknowledged) {
    throw new CloudGateError(
      "This record has a consent gap. Acknowledge the warning before sending a briefing to the cloud.",
    );
  }
  const payload = toCloudSafePayload(record);
  const pii = record.editedPii ?? record.hygiene.piiInventory;
  assertNoRawLeak(payload, record.rawNotes, pii);
  return payload;
}

export function canSendToCloud(record: InterviewRecord): { ok: true } | { ok: false; reason: string } {
  try {
    assertApprovedForCloud(record);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
