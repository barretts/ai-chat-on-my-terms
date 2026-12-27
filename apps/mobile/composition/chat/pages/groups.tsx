import { useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { SQLiteGroupConfigStore } from "@locallab/groups-config";
import type { PersonaGroupIntent } from "@locallab/personas-library";
import { GroupSetupPanel } from "../../../features/group-setup/screen";
import {
  groupModelChoices,
  type GroupModelChoice,
} from "../../../features/group-setup";
import { createId as createChatId } from "../../../platform/crypto";
import { listInstalledModels } from "../../../platform/model-download";
import type { ChatRuntime } from "../../runtime/create";
import { devGroupLabBaseUrl, devGroupLabChoice } from "../dev-group-lab";
import { useChatShell } from "./shell";

/** A saved connection that has a model chosen, as the persona and group editors list it. */
export interface ModelConnectionChoice {
  id: string;
  label: string;
  modelId: string;
}

/** Saved chat connections that have a model; reloaded each time the page asking for them opens. */
export function useModelConnections(
  runtime: Pick<ChatRuntime, "registry"> | null,
  enabled = true,
): ModelConnectionChoice[] {
  const [connections, setConnections] = useState<ModelConnectionChoice[]>([]);
  useEffect(() => {
    if (!enabled || !runtime) return;
    let active = true;
    void runtime.registry
      .list()
      .then((registrations) => {
        if (active)
          setConnections(
            registrations
              .filter(
                (registration) => registration.modelId !== "model-discovery",
              )
              .map((registration) => ({
                id: registration.id,
                label: registration.label,
                modelId: registration.modelId,
              })),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled, runtime]);
  return connections;
}

export function GroupsPage(props: {
  /** A persona sent here from the Personas page to be seated. */
  pendingSeat: PersonaGroupIntent | null;
  onPendingSeatConsumed(): void;
}) {
  const { runtime } = useChatShell();
  const router = useRouter();
  const store = useMemo(
    () => new SQLiteGroupConfigStore(runtime.db),
    [runtime.db],
  );
  const connections = useModelConnections(runtime);
  const [modelChoices, setModelChoices] = useState<GroupModelChoice[]>([]);
  useEffect(() => {
    let active = true;
    void listInstalledModels()
      .then((installed) => {
        if (active) {
          const choices = groupModelChoices(
            installed.map((model) => ({
              blobId: model.blobId,
              name: model.name,
            })),
          );
          // Dev-only harness room model (see ../dev-group-lab); null unless
          // the dev env is set on a `__DEV__` bundle.
          const devLabUrl = devGroupLabBaseUrl();
          if (devLabUrl !== null) choices.push(devGroupLabChoice(devLabUrl));
          setModelChoices(choices);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const openRoom = (roomId: string) =>
    router.push({ pathname: "/group-chat", params: { roomId } });
  return (
    <GroupSetupPanel
      store={store}
      library={runtime.identities.personas}
      connections={connections}
      createId={createChatId}
      pendingSeat={props.pendingSeat}
      onOpenRoom={openRoom}
      onPendingSeatConsumed={props.onPendingSeatConsumed}
      modelChoices={modelChoices}
      onRoomSaved={openRoom}
    />
  );
}
