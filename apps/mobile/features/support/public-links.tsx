import { useState } from "react";
import { Linking, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { resetNetworkSharingPermissions } from "../../platform/network-sharing-state";
import { OpenSourceNotices } from "./open-source-notices";

export function PublicSupportLinks() {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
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
    <View>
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
