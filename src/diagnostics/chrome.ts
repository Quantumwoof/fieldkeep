export const UNAVAILABLE_CAPABLE_LABEL =
  "Unavailable (disabled by browser policy or unsupported hardware)";

export const ON_DEVICE_UNAVAILABLE_MESSAGE =
  "This browser's on-device model is unavailable. It may be disabled by enterprise policy, a missing Chrome flag, or unsupported hardware. Privacy Lock will stay closed — on-device hygiene cannot run — until a local model is available. You can turn Privacy Lock off to run hygiene in the cloud instead.";

export type PromptApiAvailabilityStatus =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "missing"
  | "unknown";

export interface OnDeviceAvailability {
  status: PromptApiAvailabilityStatus;
  source: "LanguageModel.availability" | "ai.languageModel.capabilities" | "none";
  raw: string | null;
  /** True only when the local model is already present and usable. */
  ready: boolean;
}

export interface ChromeDiagnostics {
  userAgent: string;
  chromeVersion: number | null;
  isChromium: boolean;
  isDesktop: boolean;
  promptApiAvailable: boolean;
  promptApiName: string | null;
  online: boolean;
  /** UA/platform gate only (Chrome 139+ desktop). Not a promise that Nano will run. */
  supportsOnDevice: boolean;
  promptApiAvailability: OnDeviceAvailability | null;
  notes: string[];
}

function chromeVersionFromUa(ua: string): number | null {
  const m = ua.match(/\b(?:Chrome|Chromium)\/(\d+)/);
  return m ? Number(m[1]) : null;
}

function isExcludedBrowser(ua: string): boolean {
  return /\b(Edg|OPR|SamsungBrowser|Firefox|FxiOS)\b/.test(ua);
}

export function probeChrome(
  nav: Pick<Navigator, "userAgent" | "onLine"> = navigator,
  globalObj: Record<string, unknown> = globalThis as unknown as Record<string, unknown>,
): ChromeDiagnostics {
  const ua = nav.userAgent ?? "";
  const version = chromeVersionFromUa(ua);
  const excluded = isExcludedBrowser(ua);
  const isChromium = version !== null && !excluded;
  const isDesktop = !/Mobile|Android|iPhone|iPad/i.test(ua);
  const hasLanguageModel = typeof globalObj.LanguageModel !== "undefined";
  const ai = globalObj.ai as { languageModel?: unknown } | undefined;
  const hasWindowAi = Boolean(ai && ai.languageModel);
  const promptApiAvailable = hasLanguageModel || hasWindowAi;
  const promptApiName = hasLanguageModel
    ? "LanguageModel"
    : hasWindowAi
      ? "window.ai.languageModel"
      : null;
  const online = Boolean(nav.onLine);
  const supportsOnDevice = isChromium && (version ?? 0) >= 139 && isDesktop;
  const notes: string[] = [];
  if (!isChromium) {
    notes.push("On-device Gemini Nano needs desktop Chrome 139 or higher (not Firefox, Safari, or Edge).");
  } else if (!isDesktop) {
    notes.push("Firebase on-device inference on the web is documented for Chrome on desktop only. Phones fall back to the cloud when Privacy Lock is off.");
  } else if ((version ?? 0) < 139) {
    notes.push(`Chrome ${version} is below 139, the minimum for on-device inference.`);
  }
  if (!online) {
    notes.push("You are offline. On-device inference can still run after the model is downloaded. Cloud briefings cannot.");
  }
  return {
    userAgent: ua,
    chromeVersion: version,
    isChromium,
    isDesktop,
    promptApiAvailable,
    promptApiName,
    online,
    supportsOnDevice,
    promptApiAvailability: null,
    notes,
  };
}

export function normalizeAvailability(raw: unknown): PromptApiAvailabilityStatus {
  if (raw == null) return "missing";
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if ("availability" in obj) return normalizeAvailability(obj.availability);
    if ("available" in obj) return normalizeAvailability(obj.available);
  }
  const value = String(raw).toLowerCase().trim();
  if (value === "available" || value === "readily" || value === "yes") return "available";
  if (value === "downloadable" || value === "after-download" || value === "after_download") return "downloadable";
  if (value === "downloading") return "downloading";
  if (value === "unavailable" || value === "no" || value === "disabled" || value === "not-available") {
    return "unavailable";
  }
  return "unknown";
}

function result(
  status: PromptApiAvailabilityStatus,
  source: OnDeviceAvailability["source"],
  raw: string | null,
): OnDeviceAvailability {
  return { status, source, raw, ready: status === "available" };
}

/**
 * Ask the Prompt API whether Gemini Nano can actually run in this browser.
 * `LanguageModel.availability()` is the current API; `capabilities()` is a fallback.
 */
export async function probeLanguageModelAvailability(
  globalObj: Record<string, unknown> = globalThis as unknown as Record<string, unknown>,
): Promise<OnDeviceAvailability> {
  const LanguageModel = globalObj.LanguageModel as
    | { availability?: () => unknown }
    | undefined;
  if (LanguageModel && typeof LanguageModel.availability === "function") {
    try {
      const raw = await Promise.resolve(LanguageModel.availability());
      const status = normalizeAvailability(raw);
      return result(status, "LanguageModel.availability", stringifyRaw(raw));
    } catch {
      return result("unavailable", "LanguageModel.availability", "threw");
    }
  }

  const ai = globalObj.ai as
    | {
        languageModel?: {
          availability?: () => unknown;
          capabilities?: () => unknown;
        };
      }
    | undefined;
  const lm = ai?.languageModel;
  if (lm && typeof lm.availability === "function") {
    try {
      const raw = await Promise.resolve(lm.availability());
      return result(normalizeAvailability(raw), "ai.languageModel.capabilities", stringifyRaw(raw));
    } catch {
      return result("unavailable", "ai.languageModel.capabilities", "threw");
    }
  }
  if (lm && typeof lm.capabilities === "function") {
    try {
      const raw = await Promise.resolve(lm.capabilities());
      return result(normalizeAvailability(raw), "ai.languageModel.capabilities", stringifyRaw(raw));
    } catch {
      return result("unavailable", "ai.languageModel.capabilities", "threw");
    }
  }

  return result("missing", "none", null);
}

function stringifyRaw(raw: unknown): string {
  if (raw == null) return "null";
  if (typeof raw === "string") return raw;
  try {
    return JSON.stringify(raw);
  } catch {
    return String(raw);
  }
}

/** Label for the Diagnostics “On-device capable” row. Never says “Yes” when the Prompt API is unavailable or missing. */
export function onDeviceCapableLabel(diagnostics: ChromeDiagnostics): string {
  if (!diagnostics.supportsOnDevice) return "No";
  const availability = diagnostics.promptApiAvailability;
  if (!availability) return "Checking Prompt API…";
  if (availability.status === "unavailable" || availability.status === "missing") {
    return UNAVAILABLE_CAPABLE_LABEL;
  }
  if (availability.status === "available") return "Yes — Gemini Nano is present";
  if (availability.status === "downloadable") return "Downloadable (not installed yet)";
  if (availability.status === "downloading") return "Downloading…";
  return UNAVAILABLE_CAPABLE_LABEL;
}

export function availabilityNotes(availability: OnDeviceAvailability | null): string[] {
  if (!availability) return [];
  if (availability.status === "unavailable" || availability.status === "missing") {
    return [ON_DEVICE_UNAVAILABLE_MESSAGE];
  }
  return [];
}

/**
 * Call `initializeDeviceModel()`, but believe `LanguageModel.availability()`
 * before and after — the SDK can resolve without the model actually being usable.
 */
export async function confirmOnDeviceAfterInit(opts: {
  probe: () => Promise<OnDeviceAvailability>;
  initialize: (onProgress?: (fraction: number) => void) => Promise<void>;
  onProgress?: (fraction: number) => void;
}): Promise<{ ready: boolean; before: OnDeviceAvailability; after: OnDeviceAvailability }> {
  const before = await opts.probe();
  await opts.initialize(opts.onProgress);
  const after = await opts.probe();
  return { ready: after.status === "available", before, after };
}
