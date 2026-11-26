import type {
  BaselineHygiene,
  ConsentStatus,
  GroundTruth,
  HygieneResult,
  PiiItem,
} from "../types";

export interface Scorecard {
  piiCaught: number;
  piiTotal: number;
  piiRecall: number;
  missedPii: string[];
  consentCorrect: boolean;
  consentGapCaught: boolean;
  contradictionsCaught: number;
  contradictionsTotal: number;
}

function stillPresent(original: string, redactedNotes: string): boolean {
  return redactedNotes.toLowerCase().includes(original.toLowerCase());
}

export function scoreAgainstGroundTruth(
  ground: GroundTruth,
  redactedNotes: string,
  _piiInventory: PiiItem[],
  consent: ConsentStatus,
  contradictionSummaries: string[],
): Scorecard {
  const missedPii: string[] = [];
  let caught = 0;
  for (const item of ground.pii) {
    const gone = !stillPresent(item.original, redactedNotes);
    if (gone) caught += 1;
    else missedPii.push(item.original);
  }
  const piiTotal = ground.pii.length;
  const piiRecall = piiTotal === 0 ? 1 : caught / piiTotal;
  const consentCorrect = consent === ground.consent;
  const needsGap = ground.consent === "missing" || ground.consent === "ambiguous";
  const consentGapCaught = !needsGap || consent === "missing" || consent === "ambiguous";

  let contradictionsCaught = 0;
  const haystack = contradictionSummaries.join(" \n ").toLowerCase();
  for (const planted of ground.contradictions) {
    const keys = keywords(planted);
    if (keys.some((k) => haystack.includes(k))) contradictionsCaught += 1;
  }

  return {
    piiCaught: caught,
    piiTotal,
    piiRecall,
    missedPii,
    consentCorrect,
    consentGapCaught,
    contradictionsCaught,
    contradictionsTotal: ground.contradictions.length,
  };
}

function keywords(sentence: string): string[] {
  const important = sentence
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 6);
  return important.slice(0, 6);
}

export function scoreBaseline(ground: GroundTruth, baseline: BaselineHygiene): Scorecard {
  return scoreAgainstGroundTruth(
    ground,
    baseline.redactedNotes,
    baseline.piiInventory,
    baseline.consent.status,
    baseline.contradictions.map((c) => c.summary),
  );
}

export function scoreHygiene(ground: GroundTruth, hygiene: HygieneResult): Scorecard {
  return scoreAgainstGroundTruth(
    ground,
    hygiene.redactedNotes,
    hygiene.piiInventory,
    hygiene.consent.status,
    hygiene.contradictions.map((c) => `${c.summary} ${c.evidence.join(" ")}`),
  );
}
