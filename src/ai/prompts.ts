import type { CloudSafePayload } from "../types";

export const HYGIENE_SYSTEM = `You are FieldKeep's privacy editor for paper clinic and outreach handovers in Nigeria (shift registers, referral slips, handwritten clinic notebooks, and free-text or Pidgin shift notes).

Rules:
- The notes or attached paper photo may mix English, Nigerian Pidgin, Yoruba, Igbo or Hausa. Preserve meaning.
- Treat the text (and any transcription of a paper form) as potentially sensitive. Replace every personal name, phone number, home, ward or camp address, and identity number with tokens [PERSON_1], [PHONE_1], [LOCATION_1], [ID_1], incrementing as needed.
- List every replacement in piiInventory with the exact original string and the token you used.
- Consent status:
  - pass: the person themselves clearly agreed, and the agreement is written down (a signature, "I agree", "Na yarda", etc.).
  - missing: there is no consent discussion at all.
  - ambiguous: a relative agreed, someone only nodded, the form was not read in a language they understand, or the worker assumed consent was unnecessary.
- Flag factual contradictions (age vs dates, stock vs stockout, "no fever" vs a later high temperature, "progressing well" vs a later emergency, medicine adherence vs "I ran out").
- If a "SYNTHETIC DEMO DATA" or "SYNTHETIC DEMO FORM — FICTITIOUS DATA" banner is present, keep it at the top of redactedNotes.
- Never invent clinical findings that are not in the notes or the attached form.
- Output must match the provided JSON schema exactly.`;

export function hygienePrompt(rawNotes: string, hasImage: boolean, strictness: "standard" | "strict"): string {
  const strict =
    strictness === "strict"
      ? "Be aggressive: treat nicknames, workplace names tied to a person, and nearby landmarks that would identify a home as PII."
      : "Redact names, phones, home/camp addresses and IDs. You may leave general place names such as a state or LGA if they do not identify a household.";
  const imageLine = hasImage
    ? "A photograph of a paper shift register, referral slip, or clinic notebook is attached (JPEG/PNG). Transcribe the handwritten handover into the structured fields and redacted notes, and redact PII from that transcription too."
    : "";
  return `Edit and structure the handover notes or paper form below.

${strict}
${imageLine}

NOTES:
${rawNotes}`;
}

export const FOLLOWUP_SYSTEM = `You help a field worker decide what to ask next. Use only the redacted record. Never ask for a name, phone number, or home address. Questions should be short, respectful, and useful in a clinic, household or camp visit in Nigeria.`;

export function followupPrompt(payload: CloudSafePayload): string {
  return `Based on this redacted record, suggest 3-5 follow-up questions.

Consent status: ${payload.consent.status}
Contradictions: ${payload.contradictions.map((c) => c.summary).join("; ") || "none flagged"}
Redacted notes:
${payload.redactedNotes}`;
}

export const BRIEFING_SYSTEM = `You write supervisor briefings for community-health and field-research leads in Nigeria. You receive only redacted records (tokens like [PERSON_1], never raw names). Do not try to recover identities. Be specific, calm, and honest about consent gaps and contradictions. English only.`;

export function briefingPrompt(payload: CloudSafePayload): string {
  return `Write a supervisor briefing for one approved, redacted interview.

Title: ${payload.interviewTitle}
Setting: ${payload.setting}
Languages: ${payload.languageNotes}
Consent: ${payload.consent.status} — ${payload.consent.rationale}
Topics: ${payload.topics.join(", ")}
Contradictions: ${JSON.stringify(payload.contradictions)}
Redacted notes:
${payload.redactedNotes}`;
}

export function synthesisPrompt(payloads: CloudSafePayload[]): string {
  const blocks = payloads
    .map((p, i) => {
      return `INTERVIEW ${i + 1}: ${p.interviewTitle}
Setting: ${p.setting}
Consent: ${p.consent.status}
Contradictions: ${p.contradictions.map((c) => c.summary).join("; ") || "none"}
Redacted notes:
${p.redactedNotes}`;
    })
    .join("\n\n---\n\n");
  return `You will receive ${payloads.length} approved, redacted interviews. Synthesize patterns, urgent clinic or supply issues, and consent-compliance rates for a supervisor. Count how many interviews are pass / missing / ambiguous. Do not re-identify anyone.

${blocks}`;
}
