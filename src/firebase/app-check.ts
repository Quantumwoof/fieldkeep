import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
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

export function initAppCheck(
  app: FirebaseApp,
  settings: FieldKeepFirebaseSettings,
): AppCheck | null {
  installAppCheckDebugToken(settings.appCheckDebugToken);

  const canUseDebug = settings.appCheckDebugToken !== undefined;
  const siteKey = settings.recaptchaSiteKey;

  if (!siteKey && !canUseDebug) {
    return null;
  }

  // When only a debug token is present (typical localhost before a site key exists),
  // a dummy site key still lets initializeAppCheck run; the debug token is what
  // the backend accepts. Prefer a real reCAPTCHA Enterprise key in .env.local.
  const providerKey = siteKey || "unused-debug-only-site-key";
  return initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(providerKey),
    isTokenAutoRefreshEnabled: true,
  });
}
