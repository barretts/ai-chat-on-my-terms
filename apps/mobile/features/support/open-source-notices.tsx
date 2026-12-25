import { useMemo, useState } from "react";
import { FlatList, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Dialog, List, Portal, Searchbar, Text } from "react-native-paper";
import {
  VisibleButton as Button,
  VisibleListItem,
} from "@locallab/ui-native-primitives";
import notices from "../../assets/open-source-notices.json";

export function OpenSourceNotices() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<(typeof notices)[number] | null>(
    null,
  );
  const matches = useMemo(
    () =>
      notices.filter((item) =>
        `${item.name} ${item.license}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [query],
  );
  return (
    <View>
      <Button onPress={() => setVisible(true)}>Open-source licenses</Button>
      <Portal>
        <Dialog
          visible={visible}
          onDismiss={() => setVisible(false)}
          style={{
            maxHeight: (height - insets.top - insets.bottom) * 0.85,
            width: Math.min(760, width - insets.left - insets.right - 32),
            alignSelf: "center",
            transform: [{ translateX: (insets.left - insets.right) / 2 }],
          }}
        >
          <Dialog.Title>Open-source licenses</Dialog.Title>
          <Dialog.ScrollArea style={{ flexShrink: 1, paddingHorizontal: 0 }}>
            {selected ? (
              <ScrollView contentContainerStyle={{ padding: 16 }}>
                <Text variant="titleMedium" selectable>
                  {selected.name} {selected.version}
                </Text>
                <Text selectable>{selected.license}</Text>
                <Text selectable>{selected.repository}</Text>
                <Text selectable style={{ marginTop: 16 }}>
                  {selected.notices}
                </Text>
              </ScrollView>
            ) : (
              <>
                <Searchbar
                  accessibilityLabel="Search open-source licenses"
                  placeholder="Search libraries or licenses"
                  value={query}
                  onChangeText={setQuery}
                />
                <FlatList
                  style={{ maxHeight: 440 }}
                  data={matches}
                  keyExtractor={(item) => `${item.name}@${item.version}`}
                  renderItem={({ item }) => (
                    <VisibleListItem
                      title={item.name}
                      description={`${item.version} · ${item.license}`}
                      onPress={() => setSelected(item)}
                    />
                  )}
                />
              </>
            )}
          </Dialog.ScrollArea>
          <Dialog.Actions>
            {selected ? (
              <Button onPress={() => setSelected(null)}>All libraries</Button>
            ) : null}
            <Button onPress={() => setVisible(false)}>Done</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}
