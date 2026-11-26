import { assertApprovedForCloud, CloudGateError } from "../privacy/gate";
import type { BriefingResult, CloudSafePayload, ConsentStatus, InterviewRecord } from "../types";
import { DEFAULT_CLOUD_MODEL, DEFAULT_SYNTHESIS_MODEL, type FreeCloudModel } from "../types";
import type { HybridRuntime } from "../firebase/hybrid";
import { briefingSchema, synthesisSchema } from "./schema";
import { BRIEFING_SYSTEM, briefingPrompt, synthesisPrompt } from "./prompts";
import { parseBriefingFields, parseJsonObject } from "./parse";
import { metaFromSuccess } from "./hygiene";

export async function runBriefing(
  record: InterviewRecord,
  runtime: HybridRuntime,
  cloudModel: FreeCloudModel = DEFAULT_CLOUD_MODEL,
): Promise<BriefingResult> {
  const payload = assertApprovedForCloud(record);
  const success = await runtime.generate({
    mode: "prefer_in_cloud",
    parts: [briefingPrompt(payload)],
    schema: briefingSchema,
    systemInstruction: BRIEFING_SYSTEM,
    cloudModel,
  });
  const fields = parseBriefingFields(success.text);
  return { ...fields, meta: metaFromSuccess(success) };
}

export async function runSynthesis(
  records: InterviewRecord[],
  runtime: HybridRuntime,
  synthesisModel: FreeCloudModel = DEFAULT_SYNTHESIS_MODEL,
): Promise<BriefingResult & { consentCompliance?: string; patterns?: string[] }> {
  if (records.length < 2) {
    throw new CloudGateError("Cross-interview synthesis needs at least two approved redacted records.");
  }
  const payloads: CloudSafePayload[] = records.map((r) => assertApprovedForCloud(r));
  const success = await runtime.generate({
    mode: "prefer_in_cloud",
    parts: [synthesisPrompt(payloads)],
    schema: synthesisSchema,
    systemInstruction: BRIEFING_SYSTEM,
    cloudModel: synthesisModel,
  });
  const raw = parseJsonObject(success.text) as Record<string, unknown>;
  const fields = parseBriefingFields(success.text);
  return {
    ...fields,
    consentCompliance: typeof raw.consentCompliance === "string" ? raw.consentCompliance : undefined,
    patterns: Array.isArray(raw.patterns) ? raw.patterns.filter((p): p is string => typeof p === "string") : undefined,
    meta: metaFromSuccess(success),
  };
}

export type { ConsentStatus };
