import { ModelLeaseRegistry, type ModelLease } from "@locallab/groups-parallel";
import type { GroupRoundRecord } from "@locallab/groups-config";
import { roomModelRepliesTogether } from "../../features/group-setup/talk";

/**
 * GR-13 shared-model room runtime (T174).
 *
 * A v1 group room owns exactly ONE binding: the room's `sharedModelId`
 * resolved to an installed managed model. Per-seat
 * `providerConnectionId`/`modelId` stay on the seat rows for compatibility,
 * but the group runtime IGNORES them whenever a shared binding resolves —
 * persona replies and the topic-interest selector call all queue through
 * the same single-slot lease, and the model stays loaded between replies.
 */

export interface RoomModelBinding {
  providerConnectionId: string;
  modelRecordId: string;
  modelId: string;
}

/**
 * Resolve the room's shared model against installed models. Null means the
 * room has no shared binding; loading failure must surface as an actionable
 * error at the call site — NEVER a silent model substitution.
 */
export function resolveSharedRoomBinding(
  sharedModelId: string | null,
  installed: readonly RoomModelBinding[],
): RoomModelBinding | null {
  if (sharedModelId === null) return null;
  return installed.find((model) => model.modelId === sharedModelId) ?? null;
}

/** One lease key per shared room model so all room traffic serializes. */
export function groupModelKey(binding: RoomModelBinding): string {
  return `room:${binding.providerConnectionId}:${binding.modelId}`;
}

/** Most replies a room runs at once, however many seats it has. */
export const MAX_REPLIES_AT_ONCE = 4;

/**
 * How many replies the room's shared model can write at the same time. An
 * on-device model has one context, so its room stays at one; a model served
 * elsewhere can take one request per seat, up to MAX_REPLIES_AT_ONCE.
 */
export function roomReplyCapacity(
  sharedModelId: string | null,
  seatCount: number,
): number {
  if (!roomModelRepliesTogether(sharedModelId)) return 1;
  return Math.max(1, Math.min(Math.trunc(seatCount) || 1, MAX_REPLIES_AT_ONCE));
}

export interface GroupRuntimeOptions {
  registry: ModelLeaseRegistry;
  hostKey: string;
  modelKey: string;
  /** Replies allowed in flight at once; one when omitted. */
  capacity?: number;
  /**
   * Native unload hook (gguf `ManagedModelFiles` reference drop). Called
   * exactly once per release, only after in-flight requests settle.
   */
  unload?(modelKey: string): void | Promise<void>;
}

/**
 * Single shared model context for one room. `schedule` funnels every
 * generation through the room's slots — one unless the room's model can
 * write several replies at once (the registry's FIFO and abortable
 * waiters; no second scheduler). `release` implements the release
 * triggers — app backgrounding (ShortBackgroundExecution grace first),
 * leaving the room screen, the model-change picker, and a native
 * memory-pressure signal when the bridge exposes one: in-flight requests
 * settle or are canceled, leases drop, then the unload hook fires.
 */
export class GroupModelRuntime {
  private active = 0;
  private releasing = false;
  private idle = Promise.withResolvers<void>();
  private releasePromise: Promise<void> | undefined;

  /** How many scheduled runs may be in flight together. */
  readonly capacity: number;

  constructor(private readonly options: GroupRuntimeOptions) {
    this.capacity = Math.max(1, Math.trunc(options.capacity ?? 1) || 1);
    options.registry.setHostCapacity(options.hostKey, this.capacity);
  }

  async schedule<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (this.releasing)
      throw new Error(
        "The room model is releasing; start the turn again once it has unloaded.",
      );
    // Reserve before acquiring so a release also waits for queued waiters.
    this.active += 1;
    let lease: ModelLease | undefined;
    try {
      lease = await this.options.registry.acquire(
        this.options.modelKey,
        this.options.hostKey,
        signal,
      );
      return await run();
    } finally {
      this.active -= 1;
      lease?.release();
      if (this.active === 0) this.idle.resolve();
    }
  }

  /** Shared-model rooms release atomically; concurrent calls unload once. */
  async release(): Promise<void> {
    if (this.releasePromise) return this.releasePromise;
    this.releasePromise = this.quiesceAndUnload().finally(() => {
      this.releasePromise = undefined;
    });
    return this.releasePromise;
  }

  private async quiesceAndUnload(): Promise<void> {
    if (this.active > 0) {
      this.releasing = true;
      try {
        await this.idle.promise;
      } finally {
        this.releasing = false;
        this.idle = Promise.withResolvers<void>();
      }
    }
    await this.options.unload?.(this.options.modelKey);
  }
}
/**
 * Reopen guard: a round left "active" by a crash is stale — mark it stopped
 * so the conversation's round guard frees up, keep every saved reply, and
 * NEVER auto-resume (the next driver call always starts a fresh round).
 * Returns the round that was closed, or null when nothing was stale.
 */
export async function closeStaleRound(
  config: {
    latestRound(roomId: string): Promise<{ round: GroupRoundRecord } | null>;
    setRoundStatus(
      roundId: string,
      status: "stopped",
      seatCursor: number,
    ): Promise<void>;
  },
  roomId: string,
): Promise<GroupRoundRecord | null> {
  const latest = await config.latestRound(roomId);
  if (!latest || latest.round.status !== "active") return null;
  await config.setRoundStatus(
    latest.round.id,
    "stopped",
    latest.round.seatCursor,
  );
  return { ...latest.round, status: "stopped" };
}
