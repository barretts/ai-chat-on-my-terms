import { useState } from "react";
import { Linking, View } from "react-native";
import { Text } from "react-native-paper";
import { VisibleButton as Button } from "@locallab/ui-native-primitives";
import { resetNetworkSharingPermissions } from "../../platform/network-sharing-state";
import { OpenSourceNotices } from "./open-source-notices";
import { useAnnouncedState } from "../feedback/notice";

export function PublicSupportLinks() {
  const [error, setError] = useAnnouncedState("", "error");
  const [notice, setNotice] = useAnnouncedState("");
  const open = async (path: string) => {
    setError("");
    try {
      await Linking.openURL(`https://aichat.sosuke.com/${path}/`);
    } catch {
      setError(
        "Could not open the website. For help, email barrett@sosuke.com.",
      );
    }
  };
  return (
    <View style={{ gap: 10, marginVertical: 8 }}>
      <Button onPress={() => void open("privacy")}>Privacy policy</Button>
      <Button onPress={() => void open("support")}>Contact support</Button>
      <OpenSourceNotices />
      <Button
        onPress={() => {
          resetNetworkSharingPermissions();
          setNotice(
            "Sharing permissions reset. The app will ask before the next request to an external service.",
          );
        }}
      >
        Reset data-sharing permissions
      </Button>
      {notice ? <Text accessibilityRole="alert">{notice}</Text> : null}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}
