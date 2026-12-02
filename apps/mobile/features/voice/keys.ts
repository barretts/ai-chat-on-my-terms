import type { SecretStore } from "@locallab/security-secrets";

const VOICE_KEY_TARGET = {
  elevenlabs: {
    host: "https://api.elevenlabs.io",
    header: "xi-api-key",
  },
  xai: {
    host: "https://api.x.ai",
    header: "authorization",
  },
} as const;

export type VoiceKeyProvider = keyof typeof VOICE_KEY_TARGET;

/**
 * Stores a brought key in the secret vault and returns only the opaque
 * reference. The raw key is not written into preferences.
 */
export async function storeVoiceProviderKey(
  secrets: SecretStore,
  provider: VoiceKeyProvider,
  key: string,
): Promise<string> {
  const target = VOICE_KEY_TARGET[provider];
  const saved = await secrets.put(target.host, target.header, key);
  return saved.ref;
}
