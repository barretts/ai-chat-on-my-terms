import type { FetchLike } from "@locallab/network-http";
import type { SecretStore } from "@locallab/security-secrets";
import type { SavedConnection } from "../../features/connections";
import { savedConnectionRegistration } from "./connection-catalog";
import { verifyOpenRouterCredential } from "./provider-setup-helpers";
import { createRegisteredChatProvider } from "./providers";

/**
 * Tests a cloud provider saved in Settings the way chat will use it: through
 * its own adapter, at that provider's API address, with the saved key. Each
 * provider has its own paths and key header, so a plain /v1/models probe
 * would report a working provider as broken.
 */
export async function testSavedCloudConnection(
  connection: SavedConnection,
  secrets: SecretStore,
  fetch: FetchLike,
  signal?: AbortSignal,
): Promise<void> {
  const registration = savedConnectionRegistration(
    connection,
    "model-discovery",
  );
  if (!registration)
    throw new Error("This provider type cannot answer chats in this version.");
  if (!registration.credentialRef)
    throw new Error(`Enter an API key for ${connection.name} and save it.`);
  // OpenRouter lists models without a key, so the key is checked by itself.
  if (registration.kind === "openrouter")
    await verifyOpenRouterCredential(
      secrets,
      registration.credentialRef,
      fetch,
      signal,
    );
  const port = createRegisteredChatProvider(registration, { secrets, fetch });
  try {
    const models = await port.listModels(undefined, signal);
    if (!models.ok)
      throw Object.assign(new Error(models.error.message), {
        code: models.error.code,
      });
  } finally {
    await port.dispose?.();
  }
}
