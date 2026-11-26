import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
  Schema,
  type InlineDataPart,
  type AI,
  type TypedSchema,
} from "firebase/ai";
import type { FirebaseApp } from "firebase/app";
import { DEFAULT_CLOUD_MODEL, type FreeCloudModel, type InferenceModeValue, type InferenceSourceValue } from "../types";
import {
  confirmOnDeviceAfterInit,
  ON_DEVICE_UNAVAILABLE_MESSAGE,
  probeLanguageModelAvailability,
} from "../diagnostics/chrome";

export { InferenceMode, InferenceSource, Schema };
export type { InlineDataPart };

export const MODE_TO_SDK: Record<InferenceModeValue, (typeof InferenceMode)[keyof typeof InferenceMode]> = {
  prefer_on_device: InferenceMode.PREFER_ON_DEVICE,
  only_on_device: InferenceMode.ONLY_ON_DEVICE,
  prefer_in_cloud: InferenceMode.PREFER_IN_CLOUD,
  only_in_cloud: InferenceMode.ONLY_IN_CLOUD,
};

export function sourceFromSdk(value: unknown): InferenceSourceValue {
  if (value === InferenceSource.ON_DEVICE || value === "on_device") return "on_device";
  if (value === InferenceSource.IN_CLOUD || value === "in_cloud") return "in_cloud";
  throw new Error(`Unexpected inferenceSource from SDK: ${String(value)}`);
}

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export type PromptPart = string | InlineDataPart;

export interface GenerateRequest {
  mode: InferenceModeValue;
  parts: PromptPart[];
  /** When set, both inCloudParams.responseSchema and onDeviceParams.responseConstraint are applied. */
  schema?: Schema | TypedSchema;
  cloudModel?: FreeCloudModel;
  systemInstruction?: string;
}

export interface GenerateSuccess {
  text: string;
  source: InferenceSourceValue;
  modeRequested: InferenceModeValue;
  latencyMs: number;
  payloadBytesToCloud: number;
  modelLabel: string;
}

export interface HybridRuntime {
  ai: AI;
  onDeviceReady: boolean;
  initializeOnDevice(onProgress?: (fraction: number) => void): Promise<void>;
  generate(request: GenerateRequest): Promise<GenerateSuccess>;
}

let cached: HybridRuntime | null = null;
let deviceReady = false;
let inflightInit: Promise<void> | null = null;

export function resetHybridRuntime(): void {
  cached = null;
  deviceReady = false;
  inflightInit = null;
}

export function getHybridRuntime(app: FirebaseApp): HybridRuntime {
  if (cached) return cached;

  const ai = getAI(app, { backend: new GoogleAIBackend() });

  const runtime: HybridRuntime = {
    ai,
    get onDeviceReady() {
      return deviceReady;
    },
    async initializeOnDevice(onProgress) {
      if (deviceReady) {
        const still = await probeLanguageModelAvailability();
        if (still.status === "available") {
          onProgress?.(1);
          return;
        }
        deviceReady = false;
      }
      if (inflightInit) {
        await inflightInit;
        return;
      }
      inflightInit = (async () => {
        const model = getGenerativeModel(ai, {
          mode: InferenceMode.PREFER_ON_DEVICE,
        });
        const confirmed = await confirmOnDeviceAfterInit({
          probe: () => probeLanguageModelAvailability(),
          initialize: (cb) =>
            model.initializeDeviceModel((fraction) => {
              cb?.(fraction);
            }),
          onProgress,
        });
        deviceReady = confirmed.ready;
        if (!confirmed.ready) {
          throw new Error(ON_DEVICE_UNAVAILABLE_MESSAGE);
        }
        onProgress?.(1);
      })();
      try {
        await inflightInit;
      } finally {
        inflightInit = null;
      }
    },
    async generate(request) {
      const cloudModel = request.cloudModel ?? DEFAULT_CLOUD_MODEL;
      const mode = MODE_TO_SDK[request.mode];
      const model = getGenerativeModel(ai, {
        mode,
        inCloudParams: {
          model: cloudModel,
          systemInstruction: request.systemInstruction,
          generationConfig: request.schema
            ? {
                responseMimeType: "application/json",
                responseSchema: request.schema,
              }
            : undefined,
        },
        onDeviceParams: {
          createOptions: request.systemInstruction
            ? {
                initialPrompts: [
                  {
                    role: "system",
                    content: [{ type: "text", value: request.systemInstruction }],
                  },
                ],
              }
            : undefined,
          promptOptions: request.schema ? { responseConstraint: request.schema } : undefined,
        },
      });

      const started = performance.now();
      const result = await model.generateContent(request.parts);
      const latencyMs = Math.round(performance.now() - started);
      const text = result.response.text();
      const source = sourceFromSdk(result.response.inferenceSource);
      const payloadBytesToCloud = source === "in_cloud" ? payloadBytesFromParts(request.parts) : 0;
      const modelLabel =
        source === "on_device" ? "Gemini Nano" : cloudModelLabel(cloudModel);
      return {
        text,
        source,
        modeRequested: request.mode,
        latencyMs,
        payloadBytesToCloud,
        modelLabel,
      };
    },
  };

  cached = runtime;
  return runtime;
}

export function cloudModelLabel(model: string): string {
  if (model === "gemini-3.5-flash-lite") return "Gemini 3.5 Flash-Lite";
  if (model === "gemini-3.8-flash") return "Gemini 3.8 Flash";
  if (model === "gemini-4-hydrogen") return "Gemini 4 Hydrogen";
  return model;
}

/**
 * Bytes that will travel with a generateContent request: UTF-8 of every text
 * part plus the base64 body of every inline image (what the SDK puts on the wire).
 */
export function payloadBytesFromParts(parts: PromptPart[]): number {
  let total = 0;
  for (const part of parts) {
    if (typeof part === "string") {
      total += utf8Bytes(part);
    } else {
      total += utf8Bytes(part.inlineData?.data ?? "");
    }
  }
  return total;
}

/**
 * Pure routing rules (unit-tested).
 * Privacy Lock on: ONLY_ON_DEVICE — raw notes and paper photos never leave the device.
 * Privacy Lock off: PREFER_ON_DEVICE, and a paper photo is attached so a cloud
 * fallback to Gemini 3.5 Flash-Lite can run multimodal hygiene (the UI must
 * warn and show the exact payload byte count).
 */
export function planHygieneCall(opts: {
  privacyLock: boolean;
  hasImage: boolean;
  onDeviceReady: boolean;
}): {
  mode: InferenceModeValue;
  attachImage: boolean;
  ifOnDeviceFails: "throw" | "retry-text-prefer-on-device";
  imageMayGoToCloud: boolean;
} {
  if (opts.privacyLock) {
    return {
      mode: "only_on_device",
      attachImage: opts.hasImage,
      ifOnDeviceFails: "throw",
      imageMayGoToCloud: false,
    };
  }
  if (opts.hasImage) {
    return {
      mode: "prefer_on_device",
      attachImage: true,
      ifOnDeviceFails: "throw",
      imageMayGoToCloud: true,
    };
  }
  return {
    mode: "prefer_on_device",
    attachImage: false,
    ifOnDeviceFails: "throw",
    imageMayGoToCloud: false,
  };
}
