import { describe, expect, it } from "vitest";
import { applyBaselineRedaction } from "../src/privacy/baseline";
import { SYNTHETIC_FIXTURES } from "../src/data/fixtures";
import { scoreBaseline } from "../src/benchmark/score";

describe("naive regex baseline", () => {
  it("redacts Nigerian phone numbers in several written forms", () => {
    const notes =
      "Call 0803 441 2291 or +234 705 889 1143 or 0812-776-4308 please.";
    const result = applyBaselineRedaction(notes);
    expect(result.redactedNotes).not.toMatch(/0803/);
    expect(result.redactedNotes).not.toMatch(/705 889/);
    expect(result.redactedNotes).not.toMatch(/0812-776/);
    expect(result.piiInventory.filter((p) => p.type === "phone").length).toBeGreaterThanOrEqual(3);
  });

  it("is honest about names it cannot catch without a cue", () => {
    const notes = "Hadiza Yusuf came to the desk after prayers.";
    const result = applyBaselineRedaction(notes);
    expect(result.redactedNotes).toContain("Hadiza Yusuf");
  });

  it("scores the five seeded fixtures deterministically", () => {
    const rows = SYNTHETIC_FIXTURES.map((f) => ({
      id: f.id,
      score: scoreBaseline(f.groundTruth, applyBaselineRedaction(f.notes)),
    }));
    expect(rows).toHaveLength(5);
    // Phones should usually be caught; full address/name recall should not be perfect.
    const totalPii = rows.reduce((n, r) => n + r.score.piiTotal, 0);
    const caught = rows.reduce((n, r) => n + r.score.piiCaught, 0);
    expect(totalPii).toBeGreaterThan(15);
    expect(caught).toBeGreaterThan(0);
    expect(caught).toBeLessThan(totalPii);
    // Contradiction detector is intentionally weak.
    const contradictionsCaught = rows.reduce((n, r) => n + r.score.contradictionsCaught, 0);
    const contradictionsTotal = rows.reduce((n, r) => n + r.score.contradictionsTotal, 0);
    expect(contradictionsCaught).toBeLessThan(contradictionsTotal);
  });

  it("labels missing consent on the Bayelsa household fixture", () => {
    const fixture = SYNTHETIC_FIXTURES.find((f) => f.id === "ndd-hh-02")!;
    const result = applyBaselineRedaction(fixture.notes);
    // May be missing or (rarely) confused; the notes explicitly say consent was not taken.
    expect(["missing", "ambiguous"]).toContain(result.consent.status);
  });
});
