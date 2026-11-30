import {
  SessionSharingPermissions,
  type SharingDestination,
} from "./network-sharing-core";

interface Prompt extends SharingDestination {
  complete(accepted: boolean): void;
}

let prompt: Prompt | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};
export const subscribeToSharingPrompt = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const currentSharingPrompt = () => prompt;

export const networkSharingPermissions = new SessionSharingPermissions(
  (destination, signal) =>
    new Promise<boolean>((resolve) => {
      const cancel = () => current.complete(false);
      const current: Prompt = {
        ...destination,
        complete(accepted) {
          if (prompt !== current) return;
          signal.removeEventListener("abort", cancel);
          prompt = null;
          notify();
          resolve(accepted);
        },
      };
      prompt = current;
      signal.addEventListener("abort", cancel, { once: true });
      notify();
    }),
);

export const requestNetworkSharing = (endpoint: string, signal?: AbortSignal) =>
  networkSharingPermissions.request(endpoint, "ai", signal);

export const requestResearchSharing = (
  endpoint: string,
  signal?: AbortSignal,
) => networkSharingPermissions.request(endpoint, "research", signal);

export function resetNetworkSharingPermissions(): void {
  networkSharingPermissions.reset();
}
