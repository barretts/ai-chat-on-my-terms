export const REMOTE_EXPLANATION =
  "Chat with LM Studio, Ollama, and the other servers on mobile data or any Wi-Fi. The connection is encrypted and only the paired phone can get in. People on the same Wi-Fi cannot read it. The relay passes messages through without saving them. Pair once with a QR code in AI Chat Connect.";

export const IDLE_TTL_VALUE = "Using LM Studio default (60 min)";

export interface AdvancedKnobs {
  showRuntimeInfo: boolean;
  shareArenaResults: boolean;
  embeddingModelId: string | null;
  semanticSearch: boolean;
  liveActivity: boolean;
}

export interface PairingView {
  state: "unpaired" | "paired" | "relay-unreachable";
  diagram: readonly ["Phone", "Secure relay", "Home Server"];
  actions: readonly ["Pair", "Not now"];
  paywall: false;
  body: string;
}

export function defaultAdvancedKnobs(): AdvancedKnobs {
  return {
    showRuntimeInfo: false,
    shareArenaResults: false,
    embeddingModelId: null,
    semanticSearch: false,
    liveActivity: false,
  };
}

export function openRemoteAccess(input: {
  paired: boolean;
  relayReachable: boolean;
}): PairingView {
  const state: PairingView["state"] = !input.paired
    ? "unpaired"
    : input.relayReachable
      ? "paired"
      : "relay-unreachable";
  return {
    state,
    diagram: ["Phone", "Secure relay", "Home Server"] as const,
    actions: ["Pair", "Not now"] as const,
    paywall: false as const,
    body: REMOTE_EXPLANATION,
  };
}

export function pairingStateLabel(state: PairingView["state"]): string {
  switch (state) {
    case "unpaired":
      return "Unpaired";
    case "paired":
      return "Paired";
    case "relay-unreachable":
      return "Relay unreachable";
  }
}

export function idleTtlChoices(): readonly [typeof IDLE_TTL_VALUE] {
  return [IDLE_TTL_VALUE];
}

/** The capture did not open the other choices, so there is no menu. */
export function openIdleTtlMenu(): null {
  return null;
}

function chosenEmbedding(id: string | null): string | null {
  const trimmed = id?.trim() ?? "";
  if (!trimmed || trimmed.toLowerCase() === "none") return null;
  return trimmed;
}

export function embeddingModelLabel(knobs: AdvancedKnobs): string {
  return knobs.embeddingModelId ?? "None";
}

export function embeddingModelChoices(knobs: AdvancedKnobs): readonly string[] {
  return [embeddingModelLabel(knobs)];
}

export function setShowRuntimeInfo(
  knobs: AdvancedKnobs,
  on: boolean,
): AdvancedKnobs {
  return { ...knobs, showRuntimeInfo: on };
}

export function setLiveActivity(
  knobs: AdvancedKnobs,
  on: boolean,
): AdvancedKnobs {
  return { ...knobs, liveActivity: on };
}

export function setEmbeddingModel(
  knobs: AdvancedKnobs,
  id: string | null,
): AdvancedKnobs {
  const embeddingModelId = chosenEmbedding(id);
  return {
    ...knobs,
    embeddingModelId,
    semanticSearch: embeddingModelId ? knobs.semanticSearch : false,
  };
}

export function setSemanticSearch(
  knobs: AdvancedKnobs,
  on: boolean,
): AdvancedKnobs {
  if (!knobs.embeddingModelId) return { ...knobs, semanticSearch: false };
  return { ...knobs, semanticSearch: on };
}

export function setArenaSharing(
  knobs: AdvancedKnobs,
  on: boolean,
): { knobs: AdvancedKnobs; sent: null } {
  return { knobs: { ...knobs, shareArenaResults: on }, sent: null };
}

/** Turning the switch on does not upload. A race shares only after it finishes. */
export function shareArenaSpeedResults(_knobs: AdvancedKnobs): null {
  return null;
}
