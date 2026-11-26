import { describe, expect, it } from "vitest";
import { selectAppCheckProvider } from "../src/firebase/app-check";
import type { FieldKeepFirebaseSettings } from "../src/firebase/config";

function settings(partial: Partial<FieldKeepFirebaseSettings> = {}): FieldKeepFirebaseSettings {
  return {
    configured: true,
    config: null,
    recaptchaV3SiteKey: null,
    recaptchaEnterpriseSiteKey: null,
    appCheckDebugToken: undefined,
    missing: [],
    ...partial,
  };
}

describe("App Check provider selection", () => {
  it("prefers reCAPTCHA v3 when that site key is set", () => {
    expect(
      selectAppCheckProvider(
        settings({ recaptchaV3SiteKey: "v3-key", recaptchaEnterpriseSiteKey: "ent-key" }),
      ),
    ).toEqual({ kind: "recaptcha-v3", siteKey: "v3-key" });
  });

  it("uses reCAPTCHA Enterprise when only that site key is set", () => {
    expect(selectAppCheckProvider(settings({ recaptchaEnterpriseSiteKey: "ent-key" }))).toEqual({
      kind: "recaptcha-enterprise",
      siteKey: "ent-key",
    });
  });

  it("falls back to debug-only when a debug token is present and no site key is set", () => {
    expect(selectAppCheckProvider(settings({ appCheckDebugToken: true }))).toEqual({
      kind: "debug-only",
      siteKey: null,
    });
  });

  it("returns none when nothing is configured", () => {
    expect(selectAppCheckProvider(settings())).toEqual({ kind: "none", siteKey: null });
  });
});
