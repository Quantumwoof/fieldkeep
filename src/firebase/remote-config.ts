import { getRemoteConfig, fetchAndActivate, getString } from "firebase/remote-config";
import type { FirebaseApp } from "firebase/app";
import {
  allowlistedModel,
  DEFAULT_CLOUD_MODEL,
  DEFAULT_SYNTHESIS_MODEL,
} from "./config";
import type { FreeCloudModel } from "../types";

export interface RemoteFlags {
  available: boolean;
  defaultPrivacyLock: boolean;
  redactionStrictness: "standard" | "strict";
  cloudModel: FreeCloudModel;
  synthesisModel: FreeCloudModel;
}

export const DEFAULT_REMOTE_FLAGS: RemoteFlags = {
  available: false,
  defaultPrivacyLock: true,
  redactionStrictness: "standard",
  cloudModel: DEFAULT_CLOUD_MODEL,
  synthesisModel: DEFAULT_SYNTHESIS_MODEL,
};

/**
 * Optional. Degrades silently to defaults if Remote Config is not set up
 * (most Spark projects will not have published flags yet).
 */
export async function loadRemoteFlags(app: FirebaseApp): Promise<RemoteFlags> {
  try {
    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = 5 * 60 * 1000;
    rc.defaultConfig = {
      hygiene_default_privacy_lock: "true",
      redaction_strictness: "standard",
      cloud_model: DEFAULT_CLOUD_MODEL,
      synthesis_model: DEFAULT_SYNTHESIS_MODEL,
    };
    await fetchAndActivate(rc);
    const lock = getString(rc, "hygiene_default_privacy_lock") !== "false";
    const strictnessRaw = getString(rc, "redaction_strictness");
    const redactionStrictness = strictnessRaw === "strict" ? "strict" : "standard";
    return {
      available: true,
      defaultPrivacyLock: lock,
      redactionStrictness,
      cloudModel: allowlistedModel(getString(rc, "cloud_model"), DEFAULT_CLOUD_MODEL),
      synthesisModel: allowlistedModel(getString(rc, "synthesis_model"), DEFAULT_SYNTHESIS_MODEL),
    };
  } catch {
    return { ...DEFAULT_REMOTE_FLAGS };
  }
}
