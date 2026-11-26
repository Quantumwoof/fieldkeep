import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SYNTHETIC_FIXTURES, SYNTHETIC_DISCLAIMER } from "../src/data/fixtures";
import { PAPER_FORM_BANNER, PAPER_SAMPLES } from "../src/data/paper-samples";

const publicDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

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

describe("synthetic paper forms", () => {
  it("ships exactly two labelled JPEG samples with planted PII, consent, and a red flag", () => {
    expect(PAPER_SAMPLES).toHaveLength(2);
    expect(PAPER_SAMPLES.map((s) => s.filename).sort()).toEqual([
      "referral-slip-lokoja.jpg",
      "shift-register-enugu.jpg",
    ]);
    for (const sample of PAPER_SAMPLES) {
      expect(sample.notes.startsWith(PAPER_FORM_BANNER)).toBe(true);
      expect(sample.src).toBe(`/samples/${sample.filename}`);
      expect(sample.groundTruth.pii.length).toBeGreaterThanOrEqual(5);
      expect(sample.groundTruth.contradictions.length).toBeGreaterThanOrEqual(1);
      expect(["pass", "missing", "ambiguous"]).toContain(sample.groundTruth.consent);
      const path = join(publicDir, "samples", sample.filename);
      expect(existsSync(path), path).toBe(true);
      const bytes = readFileSync(path);
      expect(bytes[0]).toBe(0xff);
      expect(bytes[1]).toBe(0xd8);
      expect(bytes.byteLength).toBeGreaterThan(50_000);
    }
    const consents = new Set(PAPER_SAMPLES.map((s) => s.groundTruth.consent));
    expect(consents.has("pass")).toBe(true);
    expect(consents.has("ambiguous")).toBe(true);
  });
});
