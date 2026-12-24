import type { ChatProviderRegistration } from "../../composition/chat/providers";

/**
 * Saving an http:// server does not allow unencrypted traffic to it. This is
 * the origin still waiting for the person's permission, or null.
 */
export function localHttpPermissionNeeded(
  connection: Pick<
    ChatProviderRegistration,
    "endpoint" | "cleartextAuthorized"
  >,
): string | null {
  if (!connection.endpoint || connection.cleartextAuthorized === true)
    return null;
  try {
    const url = new URL(connection.endpoint);
    return url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function localHttpNotice(name: string, origin: string): string {
  return `${name} is at ${origin}. This connection is not encrypted, so others on the same network may be able to read what you send. Allow it to load this server's models and chat with them.`;
}

/** Records the permission for the address the person was shown, and no other. */
export async function allowLocalHttp(
  registry: {
    get(id: string): Promise<ChatProviderRegistration | undefined>;
    save(input: ChatProviderRegistration): Promise<void>;
  },
  connectionId: string,
  origin: string,
): Promise<ChatProviderRegistration> {
  const current = await registry.get(connectionId);
  if (!current)
    throw new Error(
      "This connection is no longer available. Open Connections and choose another server.",
    );
  if (current.cleartextAuthorized === true) return current;
  if (localHttpPermissionNeeded(current) !== origin)
    throw new Error(
      "This server's address changed. Reload Models and check the new address before allowing it.",
    );
  const allowed = { ...current, cleartextAuthorized: true };
  await registry.save(allowed);
  return allowed;
}
