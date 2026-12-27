import { openMobileDatabase } from "../../platform/database-open";
import { createAppRuntime, type AppRuntime } from "./create";

type Created = Awaited<ReturnType<typeof createAppRuntime>>;

let shared: Promise<AppRuntime> | undefined;
let interrupted: Created["recovery"]["recovered"] = [];

/**
 * Whoever is on screen sets these; startup and background work call them.
 * With nobody listening the report is dropped, as it was when the chat
 * screen had gone away.
 */
export const appRuntimeListeners: {
  onCleanupError?: (cause: unknown) => void;
  notifyReady?: (message: string) => void;
} = {};

/** One runtime for the life of the app, like the database it sits on. A failed start can be tried again. */
export function acquireAppRuntime(): Promise<AppRuntime> {
  shared ??= openMobileDatabase()
    .then((database) =>
      createAppRuntime(database, {
        onCleanupError: (cause) => appRuntimeListeners.onCleanupError?.(cause),
        notifyReady: (message) => appRuntimeListeners.notifyReady?.(message),
      }),
    )
    .then((created) => {
      interrupted = created.recovery.recovered;
      return created.runtime;
    })
    .catch((cause: unknown) => {
      shared = undefined;
      throw cause;
    });
  return shared;
}

/** Replies cut off when the app last closed. Reported once, to the first screen that asks. */
export function takeInterruptedRuns() {
  const runs = interrupted;
  interrupted = [];
  return runs;
}
