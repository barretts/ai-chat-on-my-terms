import type { ProviderPort } from "@locallab/contracts/ports";
import {
  APPLE_SYSTEM_MODEL_ID,
  createAppleModelPort,
  type AppleModelAvailability,
} from "@locallab/apple-fm-ios";
import { appleModelNative } from "@locallab/apple-fm-ios/expo";

/** Fixed registration id: there is one system model per device. */
export const APPLE_MODEL_REGISTRATION = {
  id: "00000000-0000-7000-8000-000000000029",
  label: "Apple Intelligence",
  kind: "apple-fm",
  modelId: APPLE_SYSTEM_MODEL_ID,
  allowCrossProviderRouting: false,
} as const;

/** Apple's on-device model (SystemLanguageModel). Absent on web and older builds. */
export function createAppleModelChatPort(): ProviderPort {
  return createAppleModelPort(appleModelNative());
}

/** Null where the native module is not linked. */
export async function readAppleModelAvailability(): Promise<AppleModelAvailability | null> {
  return (await appleModelNative()?.availability()) ?? null;
}
