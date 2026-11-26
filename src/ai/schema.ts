import { Schema } from "firebase/ai";

const piiItem = Schema.object({
  properties: {
    type: Schema.enumString({
      enum: ["person", "phone", "location", "id", "other"],
      description: "Category of personal data found in the notes.",
    }),
    token: Schema.string({
      description: "Replacement token such as [PERSON_1], [PHONE_1], [LOCATION_1], or [ID_1].",
    }),
    original: Schema.string({
      description: "The exact original string that was replaced. Required for local review only.",
    }),
  },
});

const answer = Schema.object({
  properties: {
    question: Schema.string({ description: "The question or topic, with any PII already tokenized." }),
    answerRedacted: Schema.string({
      description: "The answer with names, phones, addresses and IDs replaced by tokens.",
    }),
  },
});

const contradiction = Schema.object({
  properties: {
    summary: Schema.string({ description: "One-sentence description of the contradiction." }),
    evidence: Schema.array({
      items: Schema.string(),
      description: "Short quotes (already redacted) that conflict with each other.",
    }),
  },
});

export const hygieneSchema = Schema.object({
  properties: {
    interviewTitle: Schema.string({ description: "Short title for the visit, no personal names." }),
    setting: Schema.string({
      description: "Type of setting, e.g. rural PHC, household, camp, antenatal clinic.",
    }),
    languageNotes: Schema.string({
      description: "Languages or dialects used in the notes (e.g. English and Pidgin).",
    }),
    topics: Schema.array({
      items: Schema.string(),
      description: "Three to eight short topic tags.",
    }),
    answers: Schema.array({ items: answer }),
    consent: Schema.object({
      properties: {
        status: Schema.enumString({
          enum: ["pass", "missing", "ambiguous"],
          description:
            "pass = a clear, recorded yes from the person themselves; missing = no consent discussion; ambiguous = partial, third-party, or unclear consent.",
        }),
        quote: Schema.string({
          description: "Exact or close quote, with PII already replaced by tokens.",
        }),
        rationale: Schema.string({ description: "Why this status was chosen, no raw PII." }),
      },
    }),
    redactedNotes: Schema.string({
      description:
        "The full notes with every name, phone number, home/camp address and ID replaced by tokens like [PERSON_1]. Keep the rest of the wording. Preserve the SYNTHETIC DEMO DATA banner if present.",
    }),
    piiInventory: Schema.array({ items: piiItem }),
    contradictions: Schema.array({ items: contradiction }),
  },
});

export const followupSchema = Schema.object({
  properties: {
    questions: Schema.array({
      items: Schema.string(),
      description: "Three to five short follow-up questions the field worker could ask next. No PII.",
    }),
  },
});

export const briefingSchema = Schema.object({
  properties: {
    title: Schema.string(),
    executiveSummary: Schema.string({
      description: "Five to eight sentences a supervisor can read quickly. Use tokens, never raw names or phones.",
    }),
    consentStatus: Schema.enumString({ enum: ["pass", "missing", "ambiguous"] }),
    urgentIssues: Schema.array({ items: Schema.string() }),
    clinicOrSupplyFlags: Schema.array({ items: Schema.string() }),
    recommendedActions: Schema.array({ items: Schema.string() }),
    remainingRisks: Schema.array({ items: Schema.string() }),
  },
});

export const synthesisSchema = Schema.object({
  properties: {
    title: Schema.string(),
    executiveSummary: Schema.string(),
    consentStatus: Schema.enumString({
      enum: ["pass", "missing", "ambiguous"],
      description: "Overall consent-compliance picture across the set (worst gap wins if mixed).",
    }),
    consentCompliance: Schema.string({
      description: "e.g. '2 of 5 interviews have a clear recorded yes; 2 missing; 1 ambiguous.'",
    }),
    urgentIssues: Schema.array({ items: Schema.string() }),
    clinicOrSupplyFlags: Schema.array({ items: Schema.string() }),
    recommendedActions: Schema.array({ items: Schema.string() }),
    remainingRisks: Schema.array({ items: Schema.string() }),
    patterns: Schema.array({ items: Schema.string() }),
  },
});
