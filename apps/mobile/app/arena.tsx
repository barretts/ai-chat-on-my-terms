import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Text } from "react-native-paper";
import { router } from "expo-router";
import type { SQLiteArenaStore } from "../../../packages/arena/engine/src/index";
import { describeError } from "../features/diagnostics/errors";
import { readModelDeviceFacts } from "../features/models/device-facts";
import { ArenaScreen } from "../features/arena/screen";
import {
  arenaPlaces,
  deviceClassName,
  deviceFitLine,
} from "../features/arena/board";
import {
  arenaDeviceId,
  bindingForLane,
  loadArenaCatalog,
} from "../features/arena/load";
import {
  loadArenaHistory,
  openArenaStore,
  runArena,
  historyFromResult,
  type ArenaHistoryEntry,
} from "../features/arena/race";
import { deliverArenaShare, loadArenaSharing } from "../features/arena/share";
import { openMobileDatabase } from "../platform/database-open";
import { useAnnouncedState } from "../features/feedback/notice";

export default function ArenaRoute() {
  const storeRef = useRef<Promise<SQLiteArenaStore> | null>(null);
  const [ready, setReady] = useState(false);
  const [places, setPlaces] = useState(
    arenaPlaces({ phoneModels: [], backends: [] }),
  );
  const [fitLine, setFitLine] = useState(
    deviceFitLine({ os: "ios", ramBytes: null }),
  );
  const [deviceClass, setDeviceClass] = useState(deviceClassName("ios"));
  const [history, setHistory] = useState<readonly ArenaHistoryEntry[]>([]);
  const [shareResults, setShareResults] = useState(false);
  const [error, setError] = useAnnouncedState("", "error");

  const store = () => {
    storeRef.current ??= openMobileDatabase().then((db) =>
      openArenaStore(db, arenaDeviceId()),
    );
    return storeRef.current;
  };

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const facts = readModelDeviceFacts();
        if (!mounted) return;
        setFitLine(deviceFitLine({ os: facts.os, ramBytes: facts.ramBytes }));
        setDeviceClass(deviceClassName(facts.os));
        const db = await openMobileDatabase();
        const [catalog, sharing, races] = await Promise.all([
          loadArenaCatalog(),
          loadArenaSharing(db),
          store().then((arena) => loadArenaHistory(arena)),
        ]);
        if (!mounted) return;
        setPlaces(catalog);
        setShareResults(sharing);
        setHistory(races);
        setReady(true);
      } catch (cause) {
        if (!mounted) return;
        setError(
          describeError(cause, {
            operation: "Open Arena",
            recovery: "Go back and open Arena again.",
          }),
        );
        setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, justifyContent: "center" }}>
        <ActivityIndicator accessibilityLabel="Loading Arena" />
        <Text>Loading Arena</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
      <ArenaScreen
        places={places}
        fitLine={fitLine}
        history={history}
        shareResults={shareResults}
        deviceClass={deviceClass}
        onClose={() =>
          router.canGoBack() ? router.back() : router.replace("/chat")
        }
        onShare={deliverArenaShare}
        onRun={async ({ prompt, lanes }) => {
          const bindings = [];
          try {
            for (const lane of lanes) bindings.push(await bindingForLane(lane));
            const result = await runArena(await store(), {
              prompt,
              contestants: bindings,
            });
            return historyFromResult(result);
          } finally {
            await Promise.all(
              bindings.map((binding) =>
                Promise.resolve(binding.port.dispose?.()).catch(
                  () => undefined,
                ),
              ),
            );
          }
        }}
      />
    </View>
  );
}
