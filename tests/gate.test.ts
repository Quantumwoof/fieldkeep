import { describe, expect, it } from "vitest";
import { assertApprovedForCloud, CloudGateError, toCloudSafePayload } from "../src/privacy/gate";
import { findLeaks } from "../src/privacy/leak";
import { createInterview } from "../src/storage/interviews";
import type { HygieneResult, InterviewRecord } from "../src/types";

const hygiene: HygieneResult = {
  interviewTitle: "ANC visit",
  setting: "clinic",
  languageNotes: "English",
  topics: ["antenatal"],
  answers: [{ question: "Medicines?", answerRedacted: "[PERSON_1] ran out of iron tablets." }],
  consent: {
    status: "ambiguous",
    quote: "Her husband said it is okay",
    rationale: "Third-party agreement only.",
  },
  redactedNotes: "[PERSON_1] lives at [LOCATION_1]. Phone [PHONE_1]. Consent was only a nod.",
  piiInventory: [
    { type: "person", token: "[PERSON_1]", original: "Kehinde Adebayo" },
    { type: "location", token: "[LOCATION_1]", original: "Plot 7, Adeoyo Close, Off Ring Road, Ibadan" },
    { type: "phone", token: "[PHONE_1]", original: "0812-776-4308" },
  ],
  contradictions: [{ summary: "Gestational age vs EDD", evidence: ["6 months", "EDD in four weeks"] }],
};

function record(overrides: Partial<InterviewRecord> = {}): InterviewRecord {
  const base = createInterview({
    title: "ANC visit",
    rawNotes: "Kehinde Adebayo lives at Plot 7, Adeoyo Close, Off Ring Road, Ibadan. Phone 0812-776-4308.",
  });
  return { ...base, hygiene, ...overrides };
}

describe("human approval gate", () => {
  it("refuses cloud access before approval", () => {
    expect(() => assertApprovedForCloud(record())).toThrow(CloudGateError);
    expect(() => assertApprovedForCloud(record({ approval: { approved: false, consentAcknowledged: true } }))).toThrow(
      /Approve redacted record/,
    );
  });

  it("requires a consent-gap acknowledgement", () => {
    expect(() =>
      assertApprovedForCloud(record({ approval: { approved: true, consentAcknowledged: false } })),
    ).toThrow(/consent gap/i);
  });

  it("returns a payload with no raw notes, image, or original PII once approved", () => {
    const rec = record({
      approval: { approved: true, approvedAt: "2026-11-26T10:00:00.000Z", consentAcknowledged: true },
    });
    const payload = assertApprovedForCloud(rec);
    expect(payload).not.toHaveProperty("rawNotes");
    expect(payload).not.toHaveProperty("image");
    expect(payload.piiTokens.every((p) => !("original" in p))).toBe(true);
    expect(payload.redactedNotes).toContain("[PERSON_1]");
    expect(findLeaks(payload, rec.rawNotes, rec.hygiene!.piiInventory)).toEqual([]);
  });

  it("throws if someone smuggles originals into edited redacted notes", () => {
    const rec = record({
      approval: { approved: true, consentAcknowledged: true },
      editedRedactedNotes: "Please call Kehinde Adebayo at 0812-776-4308.",
    });
    expect(() => assertApprovedForCloud(rec)).toThrow(/on-device-only data/);
  });

  it("toCloudSafePayload never includes rawNotes even before approval (callers must still use the gate)", () => {
    const payload = toCloudSafePayload(record());
    expect("rawNotes" in payload).toBe(false);
    expect(JSON.stringify(payload)).not.toContain("Kehinde Adebayo");
  });
});
