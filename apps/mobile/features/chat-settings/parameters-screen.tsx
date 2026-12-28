import { useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Text } from "react-native-paper";
import {
  CONTEXT_POLICY_HELP,
  PARAMETER_KNOBS,
  contextLengthDisplay,
  knobSource,
  loadingConfig,
  openHowParamsSheet,
  parameterTabs,
  parseMaxOutputTokens,
  quickGuideLines,
  reasoningStorage,
  type ParameterKnob,
} from "@locallab/chat/parameters";
import {
  Tappable,
  VisibleSwitch as Switch,
} from "@locallab/ui-native-primitives";

export function ParametersScreen(props: {
  modelLabel?: string | undefined;
  globalValues: Readonly<Record<string, unknown>>;
  modelValues: Readonly<Record<string, unknown>>;
  onChangeGlobal: (values: Record<string, unknown>) => void;
  onChangeModel: (values: Record<string, unknown>) => void;
  onUseGlobal: () => void;
  onContextPolicy?: (policy: "stop" | "roll" | "cut-middle") => void;
  onClose?: () => void;
}) {
  const [tab, setTab] = useState<"global" | "model">("global");
  const [guideOpen, setGuideOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const tabs = parameterTabs(props.modelLabel);
  const stored = tab === "model" ? props.modelValues : props.globalValues;
  const loading = loadingConfig(
    tab === "model"
      ? { ...props.globalValues, ...props.modelValues }
      : props.globalValues,
  );

  const write = (key: string, value: unknown) => {
    const next = {
      ...stored,
      ...(key === "reasoningMode" &&
      (value === "off" ||
        value === "low" ||
        value === "medium" ||
        value === "high" ||
        value === "on")
        ? reasoningStorage(value)
        : { [key]: value }),
    };
    if (tab === "model") props.onChangeModel(next);
    else props.onChangeGlobal(next);
    if (
      key === "contextFullPolicy" &&
      (value === "stop" || value === "roll" || value === "cut-middle")
    ) {
      props.onContextPolicy?.(value);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          Model Parameters
        </Text>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel="Quick guide"
          onPress={() => {
            setGuideOpen(true);
            setHowOpen(false);
          }}
        >
          <Text>Info</Text>
        </Tappable>
        {props.onClose ? (
          <Tappable
            accessibilityRole="button"
            accessibilityLabel="Close parameters"
            onPress={props.onClose}
          >
            <Text>Close</Text>
          </Tappable>
        ) : null}
      </View>
      <Text>Set params for</Text>
      <View style={styles.row}>
        {tabs.map((item) => (
          <Tappable
            key={item.id}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: tab === item.id }}
            onPress={() => setTab(item.id)}
          >
            <Text>{item.label}</Text>
          </Tappable>
        ))}
      </View>
      {tab === "model" ? (
        <Tappable
          accessibilityRole="button"
          accessibilityLabel="Use Global params"
          onPress={props.onUseGlobal}
        >
          <Text>Use Global params</Text>
        </Tappable>
      ) : null}
      <Tappable
        accessibilityRole="button"
        accessibilityLabel="How params apply"
        onPress={() => {
          const sheet = openHowParamsSheet();
          setHowOpen(sheet.open);
          setGuideOpen(false);
        }}
      >
        <Text>How params apply</Text>
      </Tappable>
      {howOpen ? (
        <View accessibilityLabel="How params apply sheet">
          {openHowParamsSheet().layers.map((layer) => (
            <Text key={layer.id}>{layer.text}</Text>
          ))}
        </View>
      ) : null}
      {guideOpen ? (
        <View accessibilityLabel="Quick guide">
          {quickGuideLines().map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </View>
      ) : null}
      {PARAMETER_KNOBS.map((knob) => {
        const source = knobSource(
          knob.key,
          props.globalValues,
          props.modelValues,
          tab,
        );
        return (
          <KnobRow
            key={knob.key}
            knob={knob}
            value={source.value}
            layer={source.layer}
            loading={loading}
            onChange={(value) => write(knob.key, value)}
          />
        );
      })}
    </ScrollView>
  );
}

function choiceLabel(choice: string): string {
  if (choice === "cut-middle") return "Cut middle";
  if (choice === "off") return "Off";
  if (choice === "on") return "On";
  if (choice === "low") return "Low";
  if (choice === "medium") return "Medium";
  if (choice === "high") return "High";
  if (choice === "stop") return "Stop";
  if (choice === "roll") return "Roll";
  return choice;
}

function KnobRow(props: {
  knob: ParameterKnob;
  value: unknown;
  layer: "global" | "model";
  loading: ReturnType<typeof loadingConfig>;
  onChange: (value: unknown) => void;
}) {
  const help =
    props.knob.key === "contextFullPolicy" &&
    (props.value === "stop" ||
      props.value === "roll" ||
      props.value === "cut-middle")
      ? CONTEXT_POLICY_HELP[props.value]
      : props.knob.help;
  const context =
    props.knob.key === "contextWindow" && typeof props.value === "number"
      ? contextLengthDisplay(props.value)
      : undefined;
  return (
    <View style={styles.knob}>
      <Text>{props.knob.label}</Text>
      <Text>{props.layer === "model" ? "Selected model" : "Global"}</Text>
      <Text>{help}</Text>
      {context ? (
        <Text>
          {context.short} {context.slider}
        </Text>
      ) : null}
      {props.knob.kind === "boolean" ? (
        <Switch
          accessibilityLabel={props.knob.label}
          value={
            props.knob.key === "keepThinking"
              ? props.loading.keepThinking
              : props.knob.key === "flash_attention"
                ? props.loading.flashAttention
                : props.knob.key === "kv_cache_offload"
                  ? props.loading.kvOffload
                  : props.knob.key === "resize_images"
                    ? props.loading.resizeImages
                    : props.value === true
          }
          onValueChange={props.onChange}
        />
      ) : null}
      {props.knob.kind === "choice" ? (
        <View style={styles.row}>
          {props.knob.choices?.map((choice) => (
            <Tappable
              key={choice}
              accessibilityRole="button"
              accessibilityLabel={`${props.knob.label} ${choice}`}
              accessibilityState={{ selected: props.value === choice }}
              onPress={() => props.onChange(choice)}
            >
              <Text>{choiceLabel(choice)}</Text>
            </Tappable>
          ))}
        </View>
      ) : null}
      {props.knob.kind === "number" ? (
        <TextInput
          accessibilityLabel={props.knob.label}
          keyboardType="decimal-pad"
          value={props.value === undefined ? "" : String(props.value)}
          onChangeText={(text) => {
            if (props.knob.key === "max_output_tokens") {
              const parsed = parseMaxOutputTokens(text);
              if (parsed !== undefined) props.onChange(parsed);
              return;
            }
            const parsed = Number(text);
            if (Number.isFinite(parsed)) props.onChange(parsed);
          }}
          style={styles.input}
        />
      ) : null}
      {props.knob.kind === "text" ? (
        <TextInput
          accessibilityLabel={props.knob.label}
          value={props.value === undefined ? "" : String(props.value)}
          placeholder="Auto"
          onChangeText={(text) =>
            props.onChange(text.trim() === "" ? "Auto" : text)
          }
          style={styles.input}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  heading: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { fontSize: 22, fontWeight: "700", flex: 1 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  knob: { gap: 4, paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 8, padding: 8, minHeight: 44 },
});
