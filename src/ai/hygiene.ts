import type { HygieneResult, InferenceMeta, InterviewRecord } from "../types";
import { payloadBytesFromParts, planHygieneCall, type GenerateSuccess, type HybridRuntime, type InlineDataPart, type PromptPart } from "../firebase/hybrid";
import { hygieneSchema } from "./schema";
import { HYGIENE_SYSTEM, hygienePrompt } from "./prompts";
import { parseHygieneResult } from "./parse";

export interface HygieneDeps {
  runtime: HybridRuntime;
  privacyLock: boolean;
  strictness: "standard" | "strict";
}

export function imageToPart(image: { mimeType: "image/jpeg" | "image/png"; dataUrl: string }): InlineDataPart {
  const comma = image.dataUrl.indexOf(",");
  const data = comma >= 0 ? image.dataUrl.slice(comma + 1) : image.dataUrl;
  return {
    type: "inlineData",
    inlineData: { mimeType: image.mimeType, data },
  };
}

export function metaFromSuccess(success: GenerateSuccess, extra?: Partial<InferenceMeta>): InferenceMeta {
  return {
    source: success.source,
    modeRequested: success.modeRequested,
    latencyMs: success.latencyMs,
    payloadBytesToCloud: success.payloadBytesToCloud,
    modelLabel: success.modelLabel,
    ...extra,
  };
}

/** Honest pre-flight byte count for the capture UI warning (prompt + optional photo). */
export function estimateHygienePayloadBytes(
  record: Pick<InterviewRecord, "rawNotes" | "image">,
  strictness: "standard" | "strict",
): number {
  const hasImage = Boolean(record.image);
  const parts: PromptPart[] = [hygienePrompt(record.rawNotes, hasImage, strictness)];
  if (record.image) parts.push(imageToPart(record.image));
  return payloadBytesFromParts(parts);
}

/**
 * Runs structured hygiene. When Privacy Lock is on, uses ONLY_ON_DEVICE and
 * never retries in the cloud — paper photos stay on the device. When the lock
 * is off, PREFER_ON_DEVICE attaches the photo so a cloud fallback can run
 * multimodal extraction; the caller must show the exact payload byte count.
 */
export async function runHygiene(
  record: Pick<InterviewRecord, "rawNotes" | "image">,
  deps: HygieneDeps,
): Promise<{ hygiene: HygieneResult; meta: InferenceMeta }> {
  const hasImage = Boolean(record.image);
  const plan = planHygieneCall({
    privacyLock: deps.privacyLock,
    hasImage,
    onDeviceReady: deps.runtime.onDeviceReady,
  });
  const prompt = hygienePrompt(record.rawNotes, plan.attachImage, deps.strictness);

  const attempt = async (mode: typeof plan.mode, attachImage: boolean) => {
    const parts: PromptPart[] = [prompt];
    if (attachImage && record.image) parts.push(imageToPart(record.image));
    return deps.runtime.generate({
      mode,
      parts,
      schema: hygieneSchema,
      systemInstruction: HYGIENE_SYSTEM,
    });
  };

  let success: GenerateSuccess;
  let textOnlyFallback = false;
  try {
    success = await attempt(plan.mode, plan.attachImage);
  } catch (err) {
    if (plan.ifOnDeviceFails === "retry-text-prefer-on-device") {
      success = await attempt("prefer_on_device", false);
      textOnlyFallback = true;
    } else {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        deps.privacyLock
          ? `On-device hygiene failed while Privacy Lock was on, so nothing was sent to the cloud. ${message}`
          : `Hygiene failed: ${message}`,
      );
    }
  }

  if (success.source === "in_cloud" && deps.privacyLock) {
    throw new Error("Privacy Lock blocked a cloud response. Raw notes were not accepted.");
  }

  const hygiene = parseHygieneResult(success.text);
  return { hygiene, meta: metaFromSuccess(success, { textOnlyFallback }) };
}
