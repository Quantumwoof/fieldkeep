import { describe, expect, it } from "vitest";
import { clearedSessionError, hygienePrivacyCopy } from "../src/ui/format";
import type { InferenceMeta } from "../src/types";

function meta(partial: Partial<InferenceMeta> & Pick<InferenceMeta, "source">): InferenceMeta {
  return {
    modeRequested: "prefer_on_device",
    latencyMs: 40,
    payloadBytesToCloud: 0,
    modelLabel: "Gemini Nano",
    ...partial,
  };
}

describe("honest hygiene privacy copy", () => {
  it("says raw notes stayed on this device when inferenceSource is on_device", () => {
    expect(hygienePrivacyCopy(meta({ source: "on_device", payloadBytesToCloud: 0 }))).toBe(
      "Raw notes stayed on this device (0 B sent to cloud).",
    );
  });

  it("admits cloud hygiene when Privacy Lock was off and inferenceSource is in_cloud", () => {
    expect(
      hygienePrivacyCopy(
        meta({
          source: "in_cloud",
          payloadBytesToCloud: 1840,
          modeRequested: "prefer_on_device",
          modelLabel: "Gemini 3.5 Flash-Lite",
        }),
      ),
    ).toBe(
      "Privacy Lock was off — hygiene ran in the cloud (1.8 KB sent). Redacted record still requires your approval before briefing.",
    );
  });

  it("formats small cloud payloads in bytes", () => {
    expect(hygienePrivacyCopy(meta({ source: "in_cloud", payloadBytesToCloud: 99 }))).toContain(
      "(99 B sent)",
    );
  });
});

describe("stale session error clearing", () => {
  it("clears the error at the start of a hygiene run, on Privacy Lock toggle, and on success", () => {
    expect(clearedSessionError("hygiene-start")).toBeNull();
    expect(clearedSessionError("privacy-lock-toggle")).toBeNull();
    expect(clearedSessionError("hygiene-success")).toBeNull();
  });
});
