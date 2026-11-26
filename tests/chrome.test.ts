import { describe, expect, it } from "vitest";
import { probeChrome } from "../src/diagnostics/chrome";

describe("chrome capability probe", () => {
  it("marks desktop Chrome 156 as on-device capable", () => {
    const d = probeChrome(
      { userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/156.0.8078.47 Safari/537.36", onLine: true },
      { LanguageModel: function LanguageModel() {} },
    );
    expect(d.supportsOnDevice).toBe(true);
    expect(d.chromeVersion).toBe(156);
    expect(d.promptApiAvailable).toBe(true);
    expect(d.isDesktop).toBe(true);
  });

  it("does not claim on-device support on mobile Chrome", () => {
    const d = probeChrome({
      userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/156.0.0.0 Mobile Safari/537.36",
      onLine: true,
    });
    expect(d.supportsOnDevice).toBe(false);
    expect(d.notes.join(" ")).toMatch(/desktop/i);
  });
});
