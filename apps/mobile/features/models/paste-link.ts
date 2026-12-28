import type { Revision } from "@locallab/contracts/identity";
import type { JobRecord, JobStore } from "@locallab/storage/jobs";
import {
  huggingFaceLinkFromUrl,
  ModelLifecycleRegistry,
  type HuggingFaceDownloadDescriptor,
} from "@locallab/models/imports";

export interface PasteIdentity {
  readonly now: string;
  readonly id: string;
  readonly revision: Revision;
  readonly idempotencyKey: string;
}

export async function queuePastedLink(
  url: string,
  jobs: JobStore,
  identity: PasteIdentity,
): Promise<{ jobId: string; descriptor: HuggingFaceDownloadDescriptor }> {
  const descriptor = huggingFaceLinkFromUrl(url);
  if (descriptor.credentialRef)
    throw new Error("Paste link does not use an API key.");
  const state = await new ModelLifecycleRegistry().enqueueHuggingFace(
    jobs,
    descriptor,
    identity.idempotencyKey,
    identity.now,
    identity.id,
    identity.revision,
  );
  if (!state.jobId) throw new Error("Download was not queued.");
  return { jobId: state.jobId, descriptor };
}

export async function cancelPastedLink(
  jobs: JobStore,
  jobId: string,
  now: string,
): Promise<JobRecord> {
  const canceled = await jobs.transition(jobId, ["queued", "running"], {
    state: "canceled",
    finishedAt: now,
  });
  if (!canceled) throw new Error("This download can no longer be canceled.");
  return canceled;
}

function uuidV7(when = Date.now()): string {
  const bytes = new Uint8Array(16);
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues)
    throw new Error("Random bytes are unavailable.");
  cryptoApi.getRandomValues(bytes);
  const ms = BigInt(Math.max(0, when));
  bytes[0] = Number((ms >> 40n) & 0xffn);
  bytes[1] = Number((ms >> 32n) & 0xffn);
  bytes[2] = Number((ms >> 24n) & 0xffn);
  bytes[3] = Number((ms >> 16n) & 0xffn);
  bytes[4] = Number((ms >> 8n) & 0xffn);
  bytes[5] = Number(ms & 0xffn);
  const sixth = bytes[6] ?? 0;
  const eighth = bytes[8] ?? 0;
  bytes[6] = (sixth & 0x0f) | 0x70;
  bytes[8] = (eighth & 0x3f) | 0x80;
  const hex = [...bytes]
    .map((item) => item.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

let sessionDeviceId: string | undefined;
let pasteCounter = 0;

export function newPasteIdentity(idempotencyKey: string): PasteIdentity {
  pasteCounter += 1;
  const nowMs = Date.now();
  sessionDeviceId ??= uuidV7(nowMs);
  return {
    now: new Date(nowMs).toISOString(),
    id: uuidV7(nowMs + pasteCounter),
    revision: {
      wallMs: nowMs,
      counter: pasteCounter,
      deviceId: sessionDeviceId,
    },
    idempotencyKey,
  };
}
