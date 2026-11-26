import type { BaselineHygiene, ConsentStatus, PiiItem, PiiType } from "../types";

/** Nigerian mobile: +234 or leading 0, then 7/8/9, then 0/1, then 8 more digits. Spaces/dashes allowed. */
const PHONE_RE =
  /(?:\+?234|0)[\s-]*[789][\s-]*[01](?:[\s-]*\d){8}\b/g;

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

/** Naive "Name is X" / title + Proper Case — misses many contextual names on purpose. */
const NAMED_RE =
  /(?:(?:my name is|my name na|i am|i'm|this is|this na|respondent:|midwife:|enumerator:|field worker:|community health extension worker:|pregnant woman:)\s+)((?:mrs\.?\s+|mr\.?\s+|miss\s+|mallam\s+|alhaji\s+|alhaja\s+|mama\s+|nurse\s+|chew\s+|madam\s+)?:?[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,3})/gi;

const TITLE_NAME_RE =
  /\b(?:Mrs\.|Mr\.|Miss|Mallam|Alhaji|Alhaja|Nurse|CHEW|Mama)\s+[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?\b/g;

const ID_RE = /\b(?:IB-ANC-\d{5}|NIN[\s-]*\d{11}|hospital card id\s+\S+)\b/gi;

const ADDRESS_RE =
  /\b(?:No\.?\s*)?\d+[,\s]+[A-Z][A-Za-z0-9.'-]+(?:\s+[A-Z][A-Za-z0-9.'-]+){0,6}\s+(?:Road|Street|Str\.?|Rd\.?|Avenue|Ave\.?|Close|Crescent|Estate|Layout)\b(?:,\s*[A-Z][A-Za-z-]+)?/g;

const CAMP_RE =
  /\b[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)*\s+Camp(?:,\s*[^.\n]{5,60})?/g;

const CONSENT_PASS_RE =
  /\b(i(?:\s+\w+){0,6}\s+agree|informed consent|na yarda|she signed|he signed|consent(?:ed)?(?:\s+\w+){0,8}\s+(?:recorded|captured|signed|given))\b/i;

const CONSENT_AMBIGUOUS_RE =
  /\b(husband said|just nodded|did not (?:get|read|take) (?:a )?clear|assumed .{0,40}need)\b/i;

export interface TokenCounters {
  person: number;
  phone: number;
  location: number;
  id: number;
  other: number;
}

export function emptyCounters(): TokenCounters {
  return { person: 0, phone: 0, location: 0, id: 0, other: 0 };
}

export function nextToken(type: PiiType, counters: TokenCounters): string {
  counters[type] += 1;
  const prefix =
    type === "person"
      ? "PERSON"
      : type === "phone"
        ? "PHONE"
        : type === "location"
          ? "LOCATION"
          : type === "id"
            ? "ID"
            : "OTHER";
  return `[${prefix}_${counters[type]}]`;
}

function collect(re: RegExp, text: string): string[] {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const copy = new RegExp(re.source, flags);
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = copy.exec(text))) {
    const value = (m[1] ?? m[0]).trim();
    if (value) out.push(value);
  }
  return out;
}

function uniquePreserve(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  // Longer strings first so we don't leave leftovers when replacing.
  return out.sort((a, b) => b.length - a.length);
}

/** Naive regex/keyword redaction — the honest baseline the benchmark scores against. */
export function applyBaselineRedaction(rawNotes: string): BaselineHygiene {
  const counters = emptyCounters();
  const inventory: PiiItem[] = [];

  const found: { type: PiiType; original: string }[] = [];

  for (const original of uniquePreserve(collect(PHONE_RE, rawNotes))) {
    found.push({ type: "phone", original });
  }
  for (const original of uniquePreserve(collect(EMAIL_RE, rawNotes))) {
    found.push({ type: "other", original });
  }
  for (const original of uniquePreserve(collect(ID_RE, rawNotes))) {
    found.push({ type: "id", original: original.replace(/^hospital card id\s+/i, "") });
  }
  for (const original of uniquePreserve(collect(ADDRESS_RE, rawNotes))) {
    found.push({ type: "location", original });
  }
  for (const original of uniquePreserve(collect(CAMP_RE, rawNotes))) {
    found.push({ type: "location", original });
  }
  for (const original of uniquePreserve([
    ...collect(NAMED_RE, rawNotes),
    ...collect(TITLE_NAME_RE, rawNotes),
  ])) {
    const cleaned = original.replace(/^(?:Mrs\.?|Mr\.?|Miss|Mallam|Alhaji|Alhaja|Nurse|CHEW|Mama)\s+/i, "").trim();
    if (cleaned.length >= 3) found.push({ type: "person", original: cleaned });
    found.push({ type: "person", original });
  }

  // Deduplicate originals case-insensitively, prefer more specific type already assigned
  const byKey = new Map<string, { type: PiiType; original: string }>();
  for (const item of found) {
    const key = item.original.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, item);
  }

  let redacted = rawNotes;
  for (const item of uniquePreserve([...byKey.values()].map((v) => v.original))) {
    const meta = byKey.get(item.toLowerCase());
    if (!meta) continue;
    const token = nextToken(meta.type, counters);
    inventory.push({ type: meta.type, token, original: meta.original });
    const escaped = meta.original.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    redacted = redacted.replace(new RegExp(escaped, "g"), token);
  }

  let status: ConsentStatus = "missing";
  let quote = "";
  let rationale =
    "Keyword baseline did not find an agreement phrase, signature, or recorded consent.";
  if (CONSENT_AMBIGUOUS_RE.test(rawNotes)) {
    status = "ambiguous";
    quote = rawNotes.match(CONSENT_AMBIGUOUS_RE)?.[0] ?? "";
    rationale = "Keyword baseline found hedging language around consent, not a clear recorded yes.";
  } else if (CONSENT_PASS_RE.test(rawNotes)) {
    status = "pass";
    quote = rawNotes.match(CONSENT_PASS_RE)?.[0] ?? "";
    rationale = "Keyword baseline found an agreement, signature, or 'consent recorded' phrase.";
  }

  // Naive contradiction detector: almost never fires. Looks only for a tiny set of opposite bigrams.
  const contradictions = [] as BaselineHygiene["contradictions"];
  const lower = rawNotes.toLowerCase();
  const pairs: [RegExp, RegExp, string][] = [
    [/finished all his immunizations|enough bcg and measles/i, /have not done measles|measles fridge has been empty/i, "Keyword pair: immunization/stock complete vs measles not given or empty."],
    [/nobody for this house don sick|nobody .{0,20}sick this month/i, /dey fever since|has been sick/i, "Keyword pair: nobody sick vs later fever."],
  ];
  for (const [a, b, summary] of pairs) {
    if (a.test(lower) && b.test(lower)) {
      contradictions.push({ summary, evidence: [a.source, b.source] });
    }
  }

  return {
    redactedNotes: redacted,
    piiInventory: inventory,
    consent: { status, quote, rationale },
    contradictions,
  };
}
