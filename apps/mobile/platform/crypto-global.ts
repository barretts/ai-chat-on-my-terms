import * as Crypto from "expo-crypto";

/**
 * React Native has no WebCrypto global. Shared code that calls
 * `globalThis.crypto.randomUUID()` or `getRandomValues()` threw on the phone
 * ("Cannot read property 'randomUUID' of undefined"), which broke saving an
 * integrated MCP server, a tool server and a voice import. Supply the two
 * members from the native secure source; anything already present is kept.
 */
export function installCryptoGlobal(): void {
  const target = globalThis as { crypto?: Partial<Crypto> };
  const existing = target.crypto;
  if (existing?.randomUUID && existing.getRandomValues) return;
  const filled = {
    ...(existing ?? {}),
    randomUUID: existing?.randomUUID ?? (() => Crypto.randomUUID()),
    getRandomValues:
      existing?.getRandomValues ??
      (<T extends ArrayBufferView | null>(array: T): T => {
        if (array) Crypto.getRandomValues(array as never);
        return array;
      }),
  };
  try {
    target.crypto = filled as Partial<Crypto>;
  } catch {
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: filled,
    });
  }
}
