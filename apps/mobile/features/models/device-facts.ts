import { platformAllowsMlx } from "@locallab/models-catalog";
import * as Device from "expo-device";
import { Platform } from "react-native";

export interface ModelDeviceFacts {
  readonly os: string;
  readonly appleSilicon: boolean;
  readonly ramBytes: number | null;
}

export function readModelDeviceFacts(): ModelDeviceFacts {
  const os = Platform.OS;
  const ram = Device.totalMemory;
  return {
    os,
    appleSilicon: platformAllowsMlx(os),
    ramBytes:
      typeof ram === "number" && Number.isFinite(ram) && ram > 0 ? ram : null,
  };
}
