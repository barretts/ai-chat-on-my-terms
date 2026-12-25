import { useEffect, useState, useSyncExternalStore } from "react";
import { Keyboard, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Dialog, Portal, Text } from "react-native-paper";
import { VisibleButton as Button } from "@locallab/ui-native-primitives";
import type { SharingDestination } from "./network-sharing-core";
import {
  currentSharingPrompt,
  subscribeToSharingPrompt,
} from "./network-sharing-state";

/** Mounted once for native, iPad-on-Mac and web: resizing does not replace a pending permission request. */
export function NetworkSharingDialog() {
  const current = useSyncExternalStore(
    subscribeToSharingPrompt,
    currentSharingPrompt,
    currentSharingPrompt,
  );
  const [previousDestination, setPreviousDestination] =
    useState<SharingDestination | null>(null);
  const destination = current ?? previousDestination;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  useEffect(() => {
    if (!current) return;
    const { origin, purpose } = current;
    setPreviousDestination({ origin, purpose });
    Keyboard.dismiss();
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
              {destination?.origin}
            </Text>
            {destination?.origin.startsWith("http:") ? (
              <Text style={{ marginTop: 12 }}>
                This HTTP connection is not encrypted. Others on the network may
                be able to read or change the data and credentials you send.
              </Text>
            ) : null}
            <Text style={{ marginTop: 16 }}>
              {destination?.purpose === "research"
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
              permissions in Settings. If you decline, this request will not be
              sent to the service shown above.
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
