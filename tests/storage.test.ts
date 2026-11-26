import { describe, expect, it, beforeEach } from "vitest";
import {
  clearAllInterviews,
  createInterview,
  deleteInterview,
  getInterview,
  listInterviews,
  saveInterview,
} from "../src/storage/interviews";

describe("interview storage", () => {
  beforeEach(async () => {
    await clearAllInterviews();
  });

  it("round-trips a record, keeping raw notes only in the stored object", async () => {
    const rec = createInterview({
      title: "Test visit",
      rawNotes: "Secret raw notes about Amina.",
    });
    await saveInterview(rec);
    const loaded = await getInterview(rec.id);
    expect(loaded?.rawNotes).toBe("Secret raw notes about Amina.");
    expect(loaded?.title).toBe("Test visit");
    const all = await listInterviews();
    expect(all.map((r) => r.id)).toContain(rec.id);
  });

  it("deletes a record", async () => {
    const rec = createInterview({ title: "x", rawNotes: "y" });
    await saveInterview(rec);
    await deleteInterview(rec.id);
    expect(await getInterview(rec.id)).toBeUndefined();
  });
});
