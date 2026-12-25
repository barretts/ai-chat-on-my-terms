import { requireOptionalNativeModule } from "expo";
import { bridgeAppleModel, type NativeAppleSystemModel } from "./bridge";
import type { AppleModelNative } from "./index";

/** Null on web, Android and builds made before this module was linked. */
export function appleModelNative(): AppleModelNative | null {
  const module =
    requireOptionalNativeModule<NativeAppleSystemModel>("AppleSystemModel");
  return module ? bridgeAppleModel(module) : null;
}
