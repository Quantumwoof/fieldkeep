import { assertApprovedForCloud, toCloudSafePayload } from "../privacy/gate";
import type { FollowupResult, InterviewRecord } from "../types";
import type { HybridRuntime } from "../firebase/hybrid";
import { followupSchema } from "./schema";
import { FOLLOWUP_SYSTEM, followupPrompt } from "./prompts";
import { parseQuestionList } from "./parse";
import { metaFromSuccess } from "./hygiene";

/**
 * Follow-ups run on PREFER_ON_DEVICE so they still work when the network drops.
 * They are built only from the redacted / cloud-safe payload — never raw notes —
 * so a cloud fallback cannot leak originals. Privacy Lock upgrades the mode to
 * ONLY_ON_DEVICE.
 *
 * We do not require cloud-approval (the worker may want suggestions before a
 * briefing), but we still refuse to use raw notes.
 */
export async function runFollowups(
  record: InterviewRecord,
  runtime: HybridRuntime,
  privacyLock: boolean,
): Promise<FollowupResult> {
  if (!record.hygiene) {
    throw new Error("Run on-device hygiene before asking for follow-up questions.");
  }
  // Reuse the leak check even without approval, by building the safe payload directly.
  const payload = toCloudSafePayload(record);
  const mode = privacyLock ? "only_on_device" : "prefer_on_device";
  const success = await runtime.generate({
    mode,
    parts: [followupPrompt(payload)],
    schema: followupSchema,
    systemInstruction: FOLLOWUP_SYSTEM,
  });
  if (privacyLock && success.source === "in_cloud") {
    throw new Error("Privacy Lock is on; follow-ups must stay on-device.");
  }
  return { questions: parseQuestionList(success.text), meta: metaFromSuccess(success) };
}

/** Used in tests to prove briefing still requires the gate. */
export function requireCloudApproval(record: InterviewRecord) {
  return assertApprovedForCloud(record);
}
