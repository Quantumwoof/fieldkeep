import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
  type AppCheckOptions,
} from "firebase/app-check";
import type { FirebaseApp } from "firebase/app";
import type { FieldKeepFirebaseSettings } from "./config";

/**
 * Install the debug token on globalThis BEFORE initializeAppCheck.
 * The official hook is `globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN`
 * (`boolean | string`). We never log the token value.
 */
export function installAppCheckDebugToken(token: boolean | string | undefined): void {
  if (token === undefined) return;
  (globalThis as typeof globalThis & { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
    token;
}

export type AppCheckProviderKind = "recaptcha-v3" | "recaptcha-enterprise" | "debug-only" | "none";

/** Pure helper so tests can pin provider selection without touching Firebase. */
export function selectAppCheckProvider(settings: FieldKeepFirebaseSettings): {
  kind: AppCheckProviderKind;
  siteKey: string | null;
} {
  if (settings.recaptchaV3SiteKey) {
    return { kind: "recaptcha-v3", siteKey: settings.recaptchaV3SiteKey };
  }
  if (settings.recaptchaEnterpriseSiteKey) {
    return { kind: "recaptcha-enterprise", siteKey: settings.recaptchaEnterpriseSiteKey };
  }
  if (settings.appCheckDebugToken !== undefined) {
    return { kind: "debug-only", siteKey: null };
  }
  return { kind: "none", siteKey: null };
}

export function initAppCheck(
  app: FirebaseApp,
  settings: FieldKeepFirebaseSettings,
): AppCheck | null {
  installAppCheckDebugToken(settings.appCheckDebugToken);

  const selected = selectAppCheckProvider(settings);
  if (selected.kind === "none") {
    return null;
  }

  let provider: AppCheckOptions["provider"];
  if (selected.kind === "recaptcha-enterprise" && selected.siteKey) {
    provider = new ReCaptchaEnterpriseProvider(selected.siteKey);
  } else if (selected.kind === "recaptcha-v3" && selected.siteKey) {
    provider = new ReCaptchaV3Provider(selected.siteKey);
  } else {
    // Debug-token-only localhost: a dummy site key lets initializeAppCheck run;
    // the debug token is what the backend accepts. Prefer a real reCAPTCHA v3 key.
    provider = new ReCaptchaV3Provider("unused-debug-only-site-key");
  }

  return initializeAppCheck(app, {
    provider,
    isTokenAutoRefreshEnabled: true,
  });
}
