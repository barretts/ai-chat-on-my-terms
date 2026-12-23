import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { openMobileDatabase } from "../../platform/database-open";
import { DEFAULT_APPEARANCE_BEHAVIOR } from "@locallab/appearance-behavior";
import type {
  AppearanceBehaviorV1,
  BatterySnapshot,
  EffectLevel,
  SendPortLike,
} from "@locallab/appearance-behavior";
import {
  createAppearanceBehaviorStore,
  createBehaviorController,
  createLookStore,
  inertBatterySource,
  type AppearanceBehaviorStore,
  type BatterySource,
  type BehaviorController,
  type LookStore,
} from "./index";
import {
  DEFAULT_LOOK,
  normalizeLook,
  type ChatCustomize,
  type GlobalLook,
} from "./look";

export interface AppearanceBehaviorContextValue {
  readonly behavior: AppearanceBehaviorV1;
  readonly battery: BatterySnapshot | null;
  readonly active: boolean;
  readonly look: GlobalLook;
  effects: () => EffectLevel;
  plainStream: () => boolean;
  updateBehavior(behavior: AppearanceBehaviorV1): Promise<void>;
  updateLook(patch: Partial<GlobalLook>): Promise<void>;
  chatCustomize(conversationId: string): ChatCustomize | null;
  setChatCustomize(
    conversationId: string,
    value: ChatCustomize | null,
  ): Promise<void>;
  gateSendPort(inner: SendPortLike): BehaviorGateHandle;
}

export type BehaviorGateHandle = ReturnType<BehaviorController["registerGate"]>;

const AppearanceBehaviorContext =
  createContext<AppearanceBehaviorContextValue | null>(null);

function lookFromBehavior(behavior: AppearanceBehaviorV1): GlobalLook {
  return normalizeLook({
    ...DEFAULT_LOOK,
    lowBattery: behavior.lowBatteryMode === "on",
    glass: behavior.glassEnabled,
    fullWidthReplies: behavior.fullWidthReplies,
  });
}

function behaviorFromLook(look: GlobalLook): AppearanceBehaviorV1 {
  return {
    version: 1,
    glassEnabled: look.glass,
    lowBatteryMode: look.lowBattery ? "on" : "off",
    fullWidthReplies: look.fullWidthReplies,
  };
}

/** Mounts the low-battery profile once for the whole app and keeps sync
 * gates deferred while it is active; recovery flushes deferred sends. */
export function AppearanceBehaviorProvider({
  children,
  batterySource = inertBatterySource,
}: {
  children: ReactNode;
  batterySource?: BatterySource;
}) {
  const controllerRef = useRef<BehaviorController | null>(null);
  const lookStoreRef = useRef<LookStore | null>(null);
  const edited = useRef(false);
  const [behavior, setBehavior] = useState<AppearanceBehaviorV1>(
    DEFAULT_APPEARANCE_BEHAVIOR,
  );
  const [battery, setBattery] = useState<BatterySnapshot | null>(null);
  const [active, setActive] = useState(false);
  const [look, setLook] = useState<GlobalLook>(DEFAULT_LOOK);
  const [chats, setChats] = useState<ReadonlyMap<string, ChatCustomize>>(
    () => new Map(),
  );
  const lookRef = useRef(look);
  lookRef.current = look;
  useEffect(() => {
    let mounted = true;
    let controller: BehaviorController | null = null;
    let store: AppearanceBehaviorStore | null = null;
    void openMobileDatabase()
      .then((db) => {
        if (!mounted) return;
        store = createAppearanceBehaviorStore(db);
        lookStoreRef.current = createLookStore(db);
        return db.execAsync(
          "CREATE TABLE IF NOT EXISTS appearance_behavior (scope TEXT PRIMARY KEY NOT NULL, doc TEXT NOT NULL)",
        );
      })
      .then(async () => {
        if (!mounted || store === null || lookStoreRef.current === null) return;
        controller = createBehaviorController(store, batterySource);
        controllerRef.current = controller;
        await controller.start();
        const storedLook = await lookStoreRef.current.load();
        const storedChats = await lookStoreRef.current.loadChats();
        if (!mounted || edited.current) return;
        const nextLook = storedLook ?? lookFromBehavior(controller.behavior);
        if (!storedLook && controller.behavior.lowBatteryMode === "auto") {
          await controller.update(behaviorFromLook(nextLook));
        } else if (storedLook) {
          await controller.update(behaviorFromLook(storedLook));
        }
        if (!mounted) return;
        setLook(nextLook);
        setChats(storedChats);
        setBehavior(controller.behavior);
        setBattery(controller.battery);
        setActive(controller.active);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
      controller?.stop();
      controllerRef.current = null;
    };
  }, [batterySource]);
  const value = useMemo<AppearanceBehaviorContextValue>(
    () => ({
      behavior,
      battery,
      active,
      look,
      effects: () =>
        controllerRef.current?.effects() ??
        (look.lowBattery ? "reduced" : look.glass ? "glass" : "plain"),
      plainStream: () =>
        controllerRef.current?.plainStream() ?? look.lowBattery,
      async updateBehavior(next) {
        const controller = controllerRef.current;
        if (controller === null) return;
        const result = await controller.update(next);
        if (result.ok) {
          setBehavior(controller.behavior);
          setActive(controller.active);
        }
      },
      async updateLook(patch) {
        edited.current = true;
        const next = normalizeLook({ ...lookRef.current, ...patch });
        setLook(next);
        await lookStoreRef.current?.save(next);
        const controller = controllerRef.current;
        if (controller === null) return;
        const result = await controller.update(behaviorFromLook(next));
        if (result.ok) {
          setBehavior(controller.behavior);
          setActive(controller.active);
        }
      },
      chatCustomize(conversationId) {
        return chats.get(conversationId) ?? null;
      },
      async setChatCustomize(conversationId, next) {
        edited.current = true;
        setChats((current) => {
          const map = new Map(current);
          if (next === null) map.delete(conversationId);
          else map.set(conversationId, next);
          return map;
        });
        await lookStoreRef.current?.saveChat(conversationId, next);
      },
      gateSendPort(inner) {
        const controller = controllerRef.current;
        if (controller === null)
          return {
            async send(payload, requestId) {
              await inner.send(payload, requestId);
            },
            defer() {},
            async resume() {},
            deferred: false,
            pendingCount: () => 0,
          };
        return controller.registerGate(inner);
      },
    }),
    [behavior, battery, active, look, chats],
  );
  return (
    <AppearanceBehaviorContext.Provider value={value}>
      {children}
    </AppearanceBehaviorContext.Provider>
  );
}

export function useAppearanceBehavior(): AppearanceBehaviorContextValue {
  const value = useContext(AppearanceBehaviorContext);
  if (value === null)
    throw new Error(
      "useAppearanceBehavior must be used under AppearanceBehaviorProvider",
    );
  return value;
}
