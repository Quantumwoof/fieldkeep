import { describe, expect, it } from "vitest";
import { SYNTHETIC_FIXTURES, SYNTHETIC_DISCLAIMER } from "../src/data/fixtures";

describe("synthetic fixtures", () => {
  it("ships exactly five interviews, each labelled synthetic and fully planted", () => {
    expect(SYNTHETIC_FIXTURES).toHaveLength(5);
    for (const f of SYNTHETIC_FIXTURES) {
      expect(f.notes.startsWith(SYNTHETIC_DISCLAIMER)).toBe(true);
      expect(f.groundTruth.pii.length).toBeGreaterThanOrEqual(4);
      expect(f.groundTruth.contradictions.length).toBeGreaterThanOrEqual(1);
      expect(["pass", "missing", "ambiguous"]).toContain(f.groundTruth.consent);
      for (const pii of f.groundTruth.pii) {
        expect(f.notes).toContain(pii.original);
      }
    }
    const consents = new Set(SYNTHETIC_FIXTURES.map((f) => f.groundTruth.consent));
    expect(consents.has("pass")).toBe(true);
    expect(consents.has("missing")).toBe(true);
    expect(consents.has("ambiguous")).toBe(true);
  });
});
