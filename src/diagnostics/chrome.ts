export interface ChromeDiagnostics {
  userAgent: string;
  chromeVersion: number | null;
  isChromium: boolean;
  isDesktop: boolean;
  promptApiAvailable: boolean;
  promptApiName: string | null;
  online: boolean;
  supportsOnDevice: boolean;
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
  if (supportsOnDevice && !promptApiAvailable) {
    notes.push(
      "Enable chrome://flags/#prompt-api-for-gemini-nano-multimodal-input (and “Gemma 4 for Built-in AI” if listed), then restart Chrome and click Initialize On-Device Model.",
    );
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
    notes,
  };
}
