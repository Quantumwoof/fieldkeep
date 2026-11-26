import { describe, expect, it, vi } from "vitest";
import { payloadBytesFromParts, planHygieneCall, utf8Bytes } from "../src/firebase/hybrid";
import { estimateHygienePayloadBytes, imageToPart } from "../src/ai/hygiene";
import { runHygiene } from "../src/ai/hygiene";
import { runBriefing, runSynthesis } from "../src/ai/briefing";
import { runFollowups } from "../src/ai/followups";
import { CloudGateError } from "../src/privacy/gate";
import { createInterview } from "../src/storage/interviews";
import type { HybridRuntime, GenerateRequest, GenerateSuccess } from "../src/firebase/hybrid";
import type { HygieneResult, InterviewRecord } from "../src/types";

const hygieneJson = JSON.stringify({
  interviewTitle: "Household visit",
  setting: "camp",
  languageNotes: "Pidgin",
  topics: ["fever"],
  answers: [{ question: "Anyone sick?", answerRedacted: "[PERSON_1] reported a fever." }],
  consent: { status: "missing", quote: "No consent taken.", rationale: "Worker started immediately." },
  redactedNotes: "SYNTHETIC. [PERSON_1] at [LOCATION_1], phone [PHONE_1]. No consent taken. Fever since last week.",
  piiInventory: [
    { type: "person", token: "[PERSON_1]", original: "Blessing Amos" },
    { type: "location", token: "[LOCATION_1]", original: "Ijaw Waterside Camp, beside Jetty, Yenagoa" },
    { type: "phone", token: "[PHONE_1]", original: "+234 705 889 1143" },
  ],
  contradictions: [{ summary: "Nobody sick vs fever last week", evidence: ["nobody sick", "fever since last week"] }],
});

function success(partial: Partial<GenerateSuccess> & Pick<GenerateSuccess, "source" | "modeRequested">): GenerateSuccess {
  return {
    text: hygieneJson,
    latencyMs: 12,
    payloadBytesToCloud: partial.source === "in_cloud" ? 99 : 0,
    modelLabel: partial.source === "on_device" ? "Gemini Nano" : "Gemini 3.5 Flash-Lite",
    ...partial,
  };
}

function mockRuntime(impl: HybridRuntime["generate"]): HybridRuntime {
  return {
    ai: {} as HybridRuntime["ai"],
    onDeviceReady: true,
    initializeOnDevice: vi.fn(async () => undefined),
    generate: vi.fn(impl),
  };
}

const RAW = "Blessing Amos lives at Ijaw Waterside Camp, beside Jetty, Yenagoa. Call +234 705 889 1143.";

describe("hygiene routing", () => {
  it("uses ONLY_ON_DEVICE when Privacy Lock is on, including for images", () => {
    expect(planHygieneCall({ privacyLock: true, hasImage: false, onDeviceReady: true })).toMatchObject({
      mode: "only_on_device",
      ifOnDeviceFails: "throw",
    });
    expect(planHygieneCall({ privacyLock: true, hasImage: true, onDeviceReady: true }).attachImage).toBe(true);
  });

  it("keeps locked photos on-device and never plans a cloud fallback", () => {
    const locked = planHygieneCall({ privacyLock: true, hasImage: true, onDeviceReady: false });
    expect(locked.mode).toBe("only_on_device");
    expect(locked.attachImage).toBe(true);
    expect(locked.imageMayGoToCloud).toBe(false);
    expect(locked.ifOnDeviceFails).toBe("throw");
  });

  it("allows an unlocked paper photo to follow PREFER_ON_DEVICE, including a cloud fallback", () => {
    const unlockedImage = planHygieneCall({ privacyLock: false, hasImage: true, onDeviceReady: false });
    expect(unlockedImage.mode).toBe("prefer_on_device");
    expect(unlockedImage.attachImage).toBe(true);
    expect(unlockedImage.imageMayGoToCloud).toBe(true);
    expect(unlockedImage.ifOnDeviceFails).toBe("throw");
  });

  it("prefers on-device for unlocked text-only hygiene", () => {
    expect(planHygieneCall({ privacyLock: false, hasImage: false, onDeviceReady: false }).mode).toBe(
      "prefer_on_device",
    );
  });

  it("does not retry in the cloud when Privacy Lock is on and on-device throws", async () => {
    const runtime = mockRuntime(async () => {
      throw new Error("Nano not ready");
    });
    await expect(
      runHygiene({ rawNotes: RAW }, { runtime, privacyLock: true, strictness: "standard" }),
    ).rejects.toThrow(/Privacy Lock/);
    expect(runtime.generate).toHaveBeenCalledTimes(1);
    const req = vi.mocked(runtime.generate).mock.calls[0][0] as GenerateRequest;
    expect(req.mode).toBe("only_on_device");
    expect(JSON.stringify(req.parts)).toContain(RAW);
  });

  it("attaches the paper photo on an unlocked PREFER_ON_DEVICE call so cloud multimodal hygiene can run", async () => {
    const image = {
      mimeType: "image/jpeg" as const,
      dataUrl: "data:image/jpeg;base64,aaaa",
    };
    const runtime = mockRuntime(async (req) => {
      const hasImage = req.parts.some((p) => typeof p !== "string");
      expect(hasImage).toBe(true);
      return success({ source: "in_cloud", modeRequested: req.mode, payloadBytesToCloud: 400 });
    });
    const result = await runHygiene(
      { rawNotes: RAW, image },
      { runtime, privacyLock: false, strictness: "standard" },
    );
    expect(result.meta.textOnlyFallback).toBeFalsy();
    expect(result.meta.source).toBe("in_cloud");
    const calls = vi.mocked(runtime.generate).mock.calls.map((c) => c[0]);
    expect(calls).toHaveLength(1);
    expect(calls[0].mode).toBe("prefer_on_device");
    expect(calls[0].parts.some((p) => typeof p !== "string")).toBe(true);
  });
});

describe("payload byte counting", () => {
  it("counts UTF-8 text and the base64 image body that would be sent on the wire", () => {
    const image = {
      mimeType: "image/jpeg" as const,
      dataUrl: "data:image/jpeg;base64,aaaa",
    };
    const parts = ["hello", imageToPart(image)];
    expect(payloadBytesFromParts(parts)).toBe(utf8Bytes("hello") + utf8Bytes("aaaa"));
    const estimated = estimateHygienePayloadBytes({ rawNotes: RAW, image }, "standard");
    expect(estimated).toBeGreaterThan(utf8Bytes(RAW));
    expect(estimated).toBeGreaterThan(utf8Bytes("aaaa"));
  });
});

describe("cloud briefing routing", () => {
  const approved: InterviewRecord = {
    ...createInterview({ title: "Household visit", rawNotes: RAW }),
    hygiene: JSON.parse(hygieneJson) as HygieneResult,
    approval: { approved: true, consentAcknowledged: true, approvedAt: "2026-11-26T10:00:00.000Z" },
  };

  it("refuses to generate a briefing without approval, so raw notes never reach generate()", async () => {
    const runtime = mockRuntime(async () => success({ source: "in_cloud", modeRequested: "prefer_in_cloud" }));
    const unapproved = { ...approved, approval: undefined };
    await expect(runBriefing(unapproved, runtime)).rejects.toBeInstanceOf(CloudGateError);
    expect(runtime.generate).not.toHaveBeenCalled();
  });

  it("sends only redacted tokens to PREFER_IN_CLOUD after approval", async () => {
    const runtime = mockRuntime(async (req) => {
      const blob = JSON.stringify(req.parts);
      if (blob.includes("Blessing Amos") || blob.includes("+234 705")) {
        throw new Error("RAW NOTES LEAKED TO CLOUD");
      }
      return success({
        source: "in_cloud",
        modeRequested: req.mode,
        text: JSON.stringify({
          title: "Brief",
          executiveSummary: "Consent was not recorded.",
          consentStatus: "missing",
          urgentIssues: ["Fever in household"],
          clinicOrSupplyFlags: [],
          recommendedActions: ["Return for consent"],
          remainingRisks: ["Identity of household could leak if notes are forwarded raw"],
        }),
        payloadBytesToCloud: 120,
      });
    });
    const briefing = await runBriefing(approved, runtime);
    expect(briefing.meta.source).toBe("in_cloud");
    expect(briefing.meta.payloadBytesToCloud).toBeGreaterThan(0);
    const req = vi.mocked(runtime.generate).mock.calls[0][0];
    expect(req.mode).toBe("prefer_in_cloud");
    expect(JSON.stringify(req.parts)).toContain("[PERSON_1]");
    expect(JSON.stringify(req.parts)).not.toContain("Blessing Amos");
  });

  it("requires every record in a synthesis to be approved", async () => {
    const runtime = mockRuntime(async () => success({ source: "in_cloud", modeRequested: "prefer_in_cloud" }));
    const other = { ...approved, id: "other", approval: undefined };
    await expect(runSynthesis([approved, other], runtime)).rejects.toBeInstanceOf(CloudGateError);
    expect(runtime.generate).not.toHaveBeenCalled();
  });
});

describe("follow-up routing", () => {
  it("uses redacted payload and ONLY_ON_DEVICE when Privacy Lock is on", async () => {
    const rec: InterviewRecord = {
      ...createInterview({ title: "Household visit", rawNotes: RAW }),
      hygiene: JSON.parse(hygieneJson) as HygieneResult,
    };
    const runtime = mockRuntime(async (req) => {
      const blob = JSON.stringify(req.parts);
      if (blob.includes("Blessing Amos")) throw new Error("RAW NOTES LEAKED");
      return success({
        source: "on_device",
        modeRequested: req.mode,
        text: JSON.stringify({ questions: ["When did the fever start?"] }),
        payloadBytesToCloud: 0,
      });
    });
    const result = await runFollowups(rec, runtime, true);
    expect(result.questions[0]).toMatch(/fever/i);
    expect(vi.mocked(runtime.generate).mock.calls[0][0].mode).toBe("only_on_device");
  });
});
