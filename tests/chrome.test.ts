import { describe, expect, it, vi } from "vitest";
import {
  confirmOnDeviceAfterInit,
  onDeviceCapableLabel,
  probeChrome,
  probeLanguageModelAvailability,
  UNAVAILABLE_CAPABLE_LABEL,
  type ChromeDiagnostics,
} from "../src/diagnostics/chrome";

const DESKTOP_CHROME_156 = {
  userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/156.0.8078.47 Safari/537.36",
  onLine: true,
};

function desktopGate(availability: ChromeDiagnostics["promptApiAvailability"]): ChromeDiagnostics {
  const d = probeChrome(DESKTOP_CHROME_156, { LanguageModel: function LanguageModel() {} });
  d.promptApiAvailability = availability;
  return d;
}

describe("chrome capability probe", () => {
  it("treats desktop Chrome 156 as passing the version gate, but does not say Yes until the Prompt API is available", () => {
    const d = probeChrome(DESKTOP_CHROME_156, { LanguageModel: function LanguageModel() {} });
    expect(d.supportsOnDevice).toBe(true);
    expect(d.chromeVersion).toBe(156);
    expect(d.promptApiAvailable).toBe(true);
    expect(d.isDesktop).toBe(true);
    expect(onDeviceCapableLabel(d)).toBe("Checking Prompt API…");
  });

  it("does not claim on-device support on mobile Chrome", () => {
    const d = probeChrome({
      userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/156.0.0.0 Mobile Safari/537.36",
      onLine: true,
    });
    expect(d.supportsOnDevice).toBe(false);
    expect(onDeviceCapableLabel(d)).toBe("No");
    expect(d.notes.join(" ")).toMatch(/desktop/i);
  });

  it("shows Unavailable when LanguageModel.availability() is unavailable, even on Chrome 156 desktop", async () => {
    const LanguageModel = {
      availability: vi.fn(async () => "unavailable"),
    };
    const availability = await probeLanguageModelAvailability({ LanguageModel });
    expect(availability.status).toBe("unavailable");
    expect(availability.ready).toBe(false);
    expect(availability.source).toBe("LanguageModel.availability");

    const d = desktopGate(availability);
    expect(d.supportsOnDevice).toBe(true);
    expect(onDeviceCapableLabel(d)).toBe(UNAVAILABLE_CAPABLE_LABEL);
    expect(onDeviceCapableLabel(d)).not.toMatch(/yes/i);
  });

  it("shows Unavailable when the Prompt API is missing", async () => {
    const availability = await probeLanguageModelAvailability({});
    expect(availability.status).toBe("missing");
    const d = probeChrome(DESKTOP_CHROME_156, {});
    d.promptApiAvailability = availability;
    expect(onDeviceCapableLabel(d)).toBe(UNAVAILABLE_CAPABLE_LABEL);
  });

  it("shows Yes only when availability is available", async () => {
    const LanguageModel = { availability: vi.fn(async () => "available") };
    const availability = await probeLanguageModelAvailability({ LanguageModel });
    expect(availability.ready).toBe(true);
    expect(onDeviceCapableLabel(desktopGate(availability))).toBe("Yes — Gemini Nano is present");
  });

  it("reads window.ai.languageModel.capabilities() when LanguageModel is absent", async () => {
    const availability = await probeLanguageModelAvailability({
      ai: { languageModel: { capabilities: async () => ({ available: "no" }) } },
    });
    expect(availability.status).toBe("unavailable");
    expect(availability.source).toBe("ai.languageModel.capabilities");
  });

  it("does not mark the model ready if initializeDeviceModel resolves but availability stays unavailable", async () => {
    const initialize = vi.fn(async (onProgress?: (n: number) => void) => {
      onProgress?.(1);
    });
    const confirmed = await confirmOnDeviceAfterInit({
      probe: async () => ({
        status: "unavailable",
        source: "LanguageModel.availability",
        raw: "unavailable",
        ready: false,
      }),
      initialize,
    });
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(confirmed.before.status).toBe("unavailable");
    expect(confirmed.after.status).toBe("unavailable");
    expect(confirmed.ready).toBe(false);
  });

  it("marks ready only when availability is available after initializeDeviceModel", async () => {
    let current = "downloadable";
    const confirmed = await confirmOnDeviceAfterInit({
      probe: async () => ({
        status: current as "downloadable" | "available",
        source: "LanguageModel.availability",
        raw: current,
        ready: current === "available",
      }),
      initialize: async () => {
        current = "available";
      },
    });
    expect(confirmed.ready).toBe(true);
    expect(confirmed.after.status).toBe("available");
  });
});
