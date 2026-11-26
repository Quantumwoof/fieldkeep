import type { FirebaseApp } from "firebase/app";
import { getApp, getApps, initializeApp } from "firebase/app";
import { DEFAULT_CLOUD_MODEL, DEFAULT_SYNTHESIS_MODEL, FREE_CLOUD_MODELS, type FreeCloudModel } from "../types";

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export interface FieldKeepFirebaseSettings {
  configured: boolean;
  config: FirebaseWebConfig | null;
  recaptchaV3SiteKey: string | null;
  recaptchaEnterpriseSiteKey: string | null;
  /** true = mint a debug token; string = registered debug token. */
  appCheckDebugToken: boolean | string | undefined;
  missing: string[];
}

function readEnv(name: keyof ImportMetaEnv): string {
  const value = import.meta.env[name];
  return typeof value === "string" ? value.trim() : "";
}

function readDebugToken(): boolean | string | undefined {
  const fromEnv = readEnv("VITE_FIREBASE_APPCHECK_DEBUG_TOKEN");
  let token: boolean | string | undefined;
  if (fromEnv === "true") token = true;
  else if (fromEnv) token = fromEnv;

  if (typeof localStorage !== "undefined") {
    try {
      const ls = localStorage.getItem("FIREBASE_APPCHECK_DEBUG_TOKEN");
      if (ls === "true") token = true;
      else if (ls && ls.trim()) token = ls.trim();
    } catch {
      // localStorage can throw in locked-down contexts; ignore.
    }
  }
  return token;
}

export function readFirebaseSettings(): FieldKeepFirebaseSettings {
  const apiKey = readEnv("VITE_FIREBASE_API_KEY");
  const authDomain = readEnv("VITE_FIREBASE_AUTH_DOMAIN");
  const projectId = readEnv("VITE_FIREBASE_PROJECT_ID");
  const storageBucket = readEnv("VITE_FIREBASE_STORAGE_BUCKET");
  const messagingSenderId = readEnv("VITE_FIREBASE_MESSAGING_SENDER_ID");
  const appId = readEnv("VITE_FIREBASE_APP_ID");
  const recaptchaV3 = readEnv("VITE_FIREBASE_RECAPTCHA_V3_SITE_KEY");
  const recaptchaEnterprise = readEnv("VITE_FIREBASE_RECAPTCHA_ENTERPRISE_SITE_KEY");

  const missing: string[] = [];
  if (!apiKey) missing.push("VITE_FIREBASE_API_KEY");
  if (!authDomain) missing.push("VITE_FIREBASE_AUTH_DOMAIN");
  if (!projectId) missing.push("VITE_FIREBASE_PROJECT_ID");
  if (!appId) missing.push("VITE_FIREBASE_APP_ID");

  const configured = missing.length === 0;
  const config: FirebaseWebConfig | null = configured
    ? {
        apiKey,
        authDomain,
        projectId,
        storageBucket: storageBucket || undefined,
        messagingSenderId: messagingSenderId || undefined,
        appId,
      }
    : null;

  return {
    configured,
    config,
    recaptchaV3SiteKey: recaptchaV3 || null,
    recaptchaEnterpriseSiteKey: recaptchaEnterprise || null,
    appCheckDebugToken: readDebugToken(),
    missing,
  };
}

let appSingleton: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp {
  const settings = readFirebaseSettings();
  if (!settings.config) {
    throw new Error(
      `Firebase is not configured (${settings.missing.join(", ")}). Copy .env.example to .env.local.`,
    );
  }
  if (appSingleton) return appSingleton;
  appSingleton = getApps().length ? getApp() : initializeApp(settings.config);
  return appSingleton;
}

export function allowlistedModel(name: string | undefined, fallback: FreeCloudModel): FreeCloudModel {
  if (name && (FREE_CLOUD_MODELS as readonly string[]).includes(name)) {
    return name as FreeCloudModel;
  }
  return fallback;
}

export { DEFAULT_CLOUD_MODEL, DEFAULT_SYNTHESIS_MODEL, FREE_CLOUD_MODELS };
