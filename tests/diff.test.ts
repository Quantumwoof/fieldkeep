import { describe, expect, it } from "vitest";
import { diffWords } from "../src/privacy/diff";

describe("word-level diff", () => {
  it("marks replaced names as removed and tokens as added", () => {
    const segs = diffWords("My name is Ngozi Eze.", "My name is [PERSON_1].");
    const removed = segs.filter((s) => s.type === "removed").map((s) => s.text).join("");
    const added = segs.filter((s) => s.type === "added").map((s) => s.text).join("");
    expect(removed).toContain("Ngozi");
    expect(added).toContain("[PERSON_1]");
    expect(segs.some((s) => s.type === "same" && s.text.includes("My"))).toBe(true);
  });

  it("returns a single same segment when strings match", () => {
    const segs = diffWords("unchanged", "unchanged");
    expect(segs).toEqual([{ type: "same", text: "unchanged" }]);
  });
});
