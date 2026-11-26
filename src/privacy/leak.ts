import type { CloudSafePayload, PiiItem } from "../types";

const MIN_ORIGINAL = 3;

export function payloadToJson(payload: unknown): string {
  return JSON.stringify(payload);
}

/**
 * Returns leaking strings if a cloud payload still contains raw notes or known originals.
 * Short tokens are matched with word-boundary / exact inclusion, case-insensitive.
 */
export function findLeaks(
  payload: unknown,
  rawNotes: string,
  piiInventory: PiiItem[],
): string[] {
  const text = payloadToJson(payload);
  const lower = text.toLowerCase();
  const leaks: string[] = [];

  const raw = rawNotes.trim();
  if (raw.length >= 24 && lower.includes(raw.toLowerCase())) {
    leaks.push("rawNotes");
  }

  // Any explicit rawNotes key is a leak even if empty — the field should not be sent.
  if (payload && typeof payload === "object" && "rawNotes" in (payload as object)) {
    leaks.push("rawNotes-key");
  }
  if (payload && typeof payload === "object" && "image" in (payload as object)) {
    leaks.push("image-key");
  }

  for (const item of piiInventory) {
    const original = item.original.trim();
    if (original.length < MIN_ORIGINAL) continue;
    if (lower.includes(original.toLowerCase())) {
      leaks.push(original);
    }
  }
  return leaks;
}

export function assertNoRawLeak(
  payload: CloudSafePayload | unknown,
  rawNotes: string,
  piiInventory: PiiItem[],
): void {
  const leaks = findLeaks(payload, rawNotes, piiInventory);
  if (leaks.length) {
    throw new Error(
      `Cloud payload still contains on-device-only data: ${leaks.join(", ")}`,
    );
  }
}
