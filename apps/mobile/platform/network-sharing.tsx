import { useEffect, useSyncExternalStore } from "react";
import { Keyboard, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Dialog, Portal, Text } from "react-native-paper";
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
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => prompt;

export const networkSharingPermissions = new SessionSharingPermissions(
  (destination) =>
    new Promise<boolean>((resolve) => {
      const current: Prompt = {
        ...destination,
        complete(accepted) {
          if (prompt !== current) return;
          prompt = null;
          notify();
          resolve(accepted);
        },
      };
      prompt = current;
      notify();
    }),
);

export const requestNetworkSharing = (endpoint: string) =>
  networkSharingPermissions.request(endpoint, "ai");

export function resetNetworkSharingPermissions(): void {
  networkSharingPermissions.reset();
  prompt?.complete(false);
}

/** Mounted once for native, iPad-on-Mac and web: resizing does not replace a pending permission request. */
export function NetworkSharingDialog() {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  useEffect(() => {
    if (current) Keyboard.dismiss();
  }, [current]);
  return (
    <Portal>
      <Dialog
        visible={current !== null}
        onDismiss={() => current?.complete(false)}
        testID="network-sharing-dialog"
        style={{
          maxHeight: (height - insets.top - insets.bottom) * 0.85,
          width: Math.min(620, width - insets.left - insets.right - 32),
          alignSelf: "center",
          transform: [{ translateX: (insets.left - insets.right) / 2 }],
        }}
      >
        <Dialog.Title>Share with this service?</Dialog.Title>
        <Dialog.ScrollArea style={{ flexShrink: 1 }}>
          <ScrollView contentContainerStyle={{ paddingVertical: 16 }}>
            <Text
              variant="titleMedium"
              selectable
              testID="network-sharing-destination"
            >
              {current?.origin}
            </Text>
            {current?.origin.startsWith("http:") ? (
              <Text style={{ marginTop: 12 }}>
                This HTTP connection is not encrypted. Others on the network may
                be able to read or change the data and credentials you send.
              </Text>
            ) : null}
            <Text style={{ marginTop: 16 }}>
              {current?.purpose === "research"
                ? "Web research sends search queries, requested page addresses and network information to this service. Queries may include information from your conversation."
                : "Requests to this service may include your message, conversation history, instructions, selected memories, attachments, images, audio and tool results. Your saved credentials are used to authenticate with this destination."}
            </Text>
            <Text style={{ marginTop: 12 }}>
              The service operator receives this content. Its privacy and
              retention policies apply, and it may charge for use. Only allow a
              service you trust.
            </Text>
            <Text style={{ marginTop: 12 }}>
              Permission lasts until you close the app. You can reset sharing
              permissions in Settings. Declining keeps this request on your
              device.
            </Text>
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={() => current?.complete(false)}>Not now</Button>
          <Button
            onPress={() => current?.complete(true)}
            testID="allow-network-sharing"
          >
            Allow this session
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
