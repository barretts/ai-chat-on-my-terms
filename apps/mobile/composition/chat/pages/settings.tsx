import { createUnauthenticatedHttpProbe } from "../../../../../modules/lan-discovery/src";
import { requestAppLockFocus } from "../../../features/app-lock/focus";
import { createManualRedirectConnectionRequest } from "../../../features/connections";
import {
  ConnectionsScreen,
  type SettingsPage,
} from "../../../features/connections/screen";
import { type AnswerReadiness } from "../../../features/connections/servers";
import {
  dataScreenTarget,
  platformScreenHref,
} from "../../../features/connections/settings-root";
import { notifyTodo } from "../../../features/feedback/notice";
import { providerFetch } from "../../../platform/provider-fetch";
import { testSavedCloudConnection } from "../cloud-connection-test";
import { type ChatPage } from "../navigation";
import { useChatShell } from "./shell";
import { useRouter } from "expo-router";
import { type ComponentProps, useEffect, useState } from "react";
import { Platform } from "react-native";

function settingsRootDestination(
  id: string,
):
  | { panel: ChatPage }
  | { href: "/models" | "/shortcuts" | "/widgets" | "/watch" }
  | { href: "/data"; section: string }
  | null {
  const section = dataScreenTarget(id);
  if (section) return { href: "/data", section };
  const platform = platformScreenHref(id);
  if (platform) return { href: platform };
  switch (id) {
    case "model-selection":
      return { href: "/models" };
    case "model-parameters":
    case "appearance":
      return { panel: "settings" };
    case "personas":
      return { panel: "personas" };
    case "voice":
      return { panel: "voice" };
    case "transcription":
      return { panel: "voices" };
    case "memories":
      return { panel: "memory" };
    case "siri":
      return { href: "/shortcuts" };
    default:
      return null;
  }
}

export function SettingsRootPage(props: {
  /** Tells the app bar which settings page is showing and how to go back from it. */
  onPage: NonNullable<ComponentProps<typeof ConnectionsScreen>["onPage"]>;
  /** Open on the Add Server list instead of the root. */
  startMode: "add" | null;
  /** Whether anything can answer a message right now, for the status line. */
  readiness: AnswerReadiness | undefined;
  onServersChanged(): void;
  /** The open chat's connection, shown beside Model Selection. */
  modelSelectionLabel: string | undefined;
}) {
  const { runtime, phone, persona, openPage, closePage } = useChatShell();
  const router = useRouter();
  const [imageGeneration, setImageGeneration] = useState("Disabled");
  useEffect(() => {
    let active = true;
    void runtime.media.settings
      .load()
      .then((value) => {
        if (active) setImageGeneration(value.enabled ? "Enabled" : "Disabled");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [runtime]);
  return (
    <ConnectionsScreen
      repository={runtime.connectionRepo}
      secrets={runtime.secrets}
      permission={{
        request: async () =>
          Platform.OS === "ios" || Platform.OS === "android"
            ? "granted"
            : "unavailable",
      }}
      probe={createUnauthenticatedHttpProbe((input, init) =>
        providerFetch(input, { ...init, credentials: "omit" }),
      )}
      connectivity={createManualRedirectConnectionRequest((input, init) =>
        providerFetch(input, init),
      )}
      discoveryAvailable={Platform.OS === "ios" || Platform.OS === "android"}
      testCloud={(item) =>
        testSavedCloudConnection(item, runtime.secrets, providerFetch)
      }
      onPage={props.onPage}
      appBar={phone}
      {...(props.startMode ? { startMode: props.startMode } : {})}
      onChooseModel={(connectionId) =>
        router.push({
          pathname: "/models",
          params: { connection: connectionId },
        } as unknown as Parameters<typeof router.push>[0])
      }
      {...(!phone ? { onBack: closePage } : {})}
      onOpenRow={(id) => {
        const destination = settingsRootDestination(id);
        if (!destination) {
          if (id === "app-lock") {
            requestAppLockFocus();
            openPage("settings");
          } else
            notifyTodo(
              `the “${id}” row does not open anything yet. Needed: a screen for it, or remove the row.`,
            );
          return;
        }
        if ("href" in destination) {
          if ("section" in destination)
            router.push({
              pathname: "/data",
              params: { section: destination.section },
            } as unknown as Parameters<typeof router.push>[0]);
          else
            router.push(
              destination.href as unknown as Parameters<typeof router.push>[0],
            );
          return;
        }
        openPage(destination.panel);
      }}
      {...(props.readiness ? { readiness: props.readiness } : {})}
      onServersChanged={props.onServersChanged}
      {...(props.modelSelectionLabel
        ? { modelSelectionLabel: props.modelSelectionLabel }
        : {})}
      {...(persona?.name ? { personaName: persona.name } : {})}
      imageGeneration={imageGeneration}
    />
  );
}
