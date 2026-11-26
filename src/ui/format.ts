import type { InferenceMeta, InferenceSourceValue } from "../types";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatMs(ms: number): string {
  return `${Math.max(0, Math.round(ms))} ms`;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function sourceLabel(source: InferenceSourceValue, modelLabel: string): { className: string; text: string } {
  if (source === "on_device") {
    return { className: "pill pill-on-device", text: `On this device · ${modelLabel || "Gemini Nano"}` };
  }
  return { className: "pill pill-in-cloud", text: `In the cloud · ${modelLabel || "Gemini 3.5 Flash-Lite"}` };
}

export function metaBadge(meta: InferenceMeta): string {
  const src = sourceLabel(meta.source, meta.modelLabel);
  const fallback = meta.textOnlyFallback
    ? `<span class="pill pill-warn">Image kept local · text-only fallback</span>`
    : "";
  return `<span class="${src.className}" title="inferenceSource from the Firebase AI Logic SDK">${escapeHtml(src.text)}</span>
    <span class="pill pill-off">${formatMs(meta.latencyMs)}</span>
    <span class="pill ${meta.payloadBytesToCloud === 0 ? "pill-ok" : "pill-in-cloud"}">Payload to cloud: ${formatBytes(meta.payloadBytesToCloud)}</span>
    ${fallback}`;
}

export function formatWhen(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Exact, honest review-gate copy from the SDK inferenceSource. */
export function hygienePrivacyCopy(meta: InferenceMeta | undefined): string {
  if (!meta) {
    return "Inspect every redaction, then explicitly approve a cloud briefing. Raw notes stay in this browser until you approve a briefing.";
  }
  if (meta.source === "on_device") {
    return "Raw notes and paper photos stayed on this device (0 B sent to cloud).";
  }
  return `Privacy Lock was off — hygiene ran in the cloud (${formatBytes(meta.payloadBytesToCloud)} sent). Redacted handover still requires your approval before briefing.`;
}

export const HYGIENE_RUN_LABEL_LOCKED = "Run on-device hygiene (0 B cloud)";
export const HYGIENE_RUN_LABEL_UNLOCKED = "Run hygiene (cloud fallback allowed)";

export function hygieneRunButtonLabel(privacyLock: boolean): string {
  return privacyLock ? HYGIENE_RUN_LABEL_LOCKED : HYGIENE_RUN_LABEL_UNLOCKED;
}

/** Honest, pre-run notice shown whenever a paper photo is attached. */
export function photoPrivacyNotice(opts: { privacyLock: boolean; estimatedBytes: number }): string {
  if (opts.privacyLock) {
    return "This paper photo stays on this device. Hygiene will run as ONLY_ON_DEVICE (Gemini Nano). If Nano is not available, the run fails closed — the photo is never sent to the cloud. Turn Privacy Lock off only if you want a cloud fallback for demo testing on a browser without Nano.";
  }
  return `Privacy Lock is off. If Gemini Nano is not available on this browser, this paper photo and the accompanying notes will be sent to Gemini 3.5 Flash-Lite in the cloud for multimodal hygiene (estimated ${formatBytes(opts.estimatedBytes)}). The exact byte count will be shown on the result. Do not use a real patient form.`;
}

export type SessionErrorClearEvent = "hygiene-start" | "privacy-lock-toggle" | "hygiene-success";

/** Session error banners must be cleared on these events so a failed lock-on run cannot linger. */
export function clearedSessionError(_event: SessionErrorClearEvent): null {
  return null;
}
