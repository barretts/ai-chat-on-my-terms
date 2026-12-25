import { useState } from "react";
import { View } from "react-native";
import { Text } from "react-native-paper";
import {
  NativeButton,
  NativeDropdown,
  NativeInput,
  NativeSurface,
  Tappable,
  VisibleSwitch as Switch,
} from "@locallab/ui-native-primitives";
import {
  AUTO_SUBTITLE,
  AUTO_TITLE,
  BACKEND_HELP,
  ENABLE_SUBTITLE,
  ENABLE_TITLE,
  EXPRESSION_INTRO,
  GALLERY_ROW_SUBTITLE,
  GALLERY_ROW_TITLE,
  ON_DEVICE_SECTION,
  ON_DEVICE_SUBTITLE,
  ON_DEVICE_TITLE,
  PARAMETERS_SUBTITLE,
  PARAMETERS_TITLE,
  PROMPT_STYLE_HELP,
  REVIEW_SUBTITLE,
  REVIEW_TITLE,
  TEMPLATE_IDS,
  TEMPLATE_LABELS,
  TIGHT_RAM,
  backendChoices,
  backendControls,
  deviceRamLine,
  discoveredUrl,
  findLocalImageServer,
  galleryPresentation,
  onDeviceSection,
  openInChat,
  probeImageServer,
  promptStyleCount,
  reduceImageForm,
  storageUsedLabel,
  templateCount,
  tightRamWarning,
  viewGalleryImage,
  visibleSdAssets,
  type GalleryImage,
  type ImageForm,
  type ImagePlatform,
  type SdFilter,
  type ServerProbe,
  type TemplateId,
  type WorkflowChoice,
} from "./image-generation";
import { useAnnouncedState, notifyUnwired } from "../feedback/notice";

/** Same inner spacing as the other settings surfaces (16 padding, 12 gap). */
const surfaceSpacing = { padding: 16, gap: 12 } as const;

export interface ImageGenerationScreenProps {
  platform: ImagePlatform;
  form: ImageForm;
  onChange(next: ImageForm): void;
  enabled: boolean;
  promptReview: boolean;
  autoGenerate: boolean;
  onEnabled(value: boolean): void;
  onPromptReview(value: boolean): void;
  onAutoGenerate(value: boolean): void;
  ramGb?: number;
  gallery: readonly GalleryImage[];
  onDeleteGallery(id: string): void;
  onOpenInChat?(target: { conversationId: string; messageId: string }): void;
  workflows: readonly WorkflowChoice[];
  probeServer?(url: string): Promise<boolean>;
  discoverServers?(): Promise<readonly ServerProbe[]>;
}

type Page = "home" | "gallery" | "device" | "expressions";

export function ImageGenerationScreen(props: ImageGenerationScreenProps) {
  const ramGb = props.ramGb ?? 12;
  const [page, setPage] = useState<Page>("home");
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [notice, setNotice] = useAnnouncedState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SdFilter>("all");
  const [parametersOpen, setParametersOpen] = useState(false);
  const form = props.form;
  const apply = (action: Parameters<typeof reduceImageForm>[1]) =>
    props.onChange(reduceImageForm(form, action));
  const controls = backendControls(form.backend);
  const device = onDeviceSection(props.platform);
  const gallery = galleryPresentation(props.gallery);
  const viewing = props.gallery.find((item) => item.id === viewingId) ?? null;

  const testServer = () => {
    const probe = props.probeServer ?? probeImageServer;
    void probe(form.url)
      .then((answered) => apply({ type: "test", answered }))
      .catch(() => apply({ type: "test", answered: false }));
  };

  const findServer = () => {
    const discover = props.discoverServers
      ? props.discoverServers().then((probes) => discoveredUrl(probes))
      : findLocalImageServer(props.probeServer);
    void discover
      .then((url) => apply({ type: "find", url }))
      .catch(() => apply({ type: "find", url: null }));
  };

  if (page === "gallery")
    return (
      <NativeSurface
        accessibilityLabel="Generated images"
        style={surfaceSpacing}
      >
        <NativeButton
          accessibilityLabel="Back to image generation"
          onPress={() => {
            setPage("home");
            setViewingId(null);
          }}
        >
          Back
        </NativeButton>
        <Text variant="titleMedium">{GALLERY_ROW_TITLE}</Text>
        {gallery.empty ? (
          <View>
            <Text accessibilityLabel={gallery.title}>{gallery.title}</Text>
            <Text>{gallery.body}</Text>
          </View>
        ) : (
          gallery.items.map((item) => (
            <View key={item.id} style={{ gap: 6, paddingVertical: 8 }}>
              <Text>{item.prompt}</Text>
              {viewing?.id === item.id ? (
                <Text accessibilityLabel="Opened image">
                  {viewGalleryImage(item).prompt}
                </Text>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                <NativeButton
                  accessibilityLabel={`View ${item.prompt}`}
                  onPress={() => setViewingId(viewGalleryImage(item).id)}
                >
                  View
                </NativeButton>
                {item.messageId.trim() !== "" ? (
                  <NativeButton
                    accessibilityLabel={`Open ${item.prompt} in chat`}
                    onPress={() => {
                      const target = openInChat(item);
                      {
                        if (props.onOpenInChat) props.onOpenInChat(target);
                        else notifyUnwired("Open in chat");
                      }
                      setNotice(
                        `Opens the chat at message ${target.messageId}.`,
                      );
                    }}
                  >
                    Open in chat
                  </NativeButton>
                ) : null}
                <NativeButton
                  tone="danger"
                  accessibilityLabel={`Delete ${item.prompt}`}
                  onPress={() => props.onDeleteGallery(item.id)}
                >
                  Delete
                </NativeButton>
              </View>
            </View>
          ))
        )}
        {notice !== "" ? <Text>{notice}</Text> : null}
      </NativeSurface>
    );

  if (page === "device" && device.visible)
    return (
      <NativeSurface
        accessibilityLabel="On-device Stable Diffusion"
        style={surfaceSpacing}
      >
        <NativeButton
          accessibilityLabel="Back to image generation"
          onPress={() => setPage("home")}
        >
          Back
        </NativeButton>
        <Text variant="titleMedium">On-Device Stable Diffusion</Text>
        <Text>Storage used {storageUsedLabel(form.downloadedIds)}</Text>
        <Text>{deviceRamLine(props.platform, ramGb)}</Text>
        <NativeInput
          accessibilityLabel="Search SD assets"
          label="Search SD assets..."
          value={query}
          onChangeText={setQuery}
        />
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {(
            [
              ["all", "All"],
              ["checkpoint", "Checkpoints"],
              ["lora", "LoRAs"],
              ["vae", "VAEs"],
            ] as const
          ).map(([id, label]) => (
            <NativeButton
              key={id}
              accessibilityLabel={label}
              mode={filter === id ? "contained" : "outlined"}
              onPress={() => setFilter(id)}
            >
              {label}
            </NativeButton>
          ))}
        </View>
        {visibleSdAssets(query, filter).map((asset) => {
          const downloaded = form.downloadedIds.includes(asset.id);
          const warning = tightRamWarning(asset, ramGb);
          const confirming = form.pendingDownloadId === asset.id;
          return (
            <View key={asset.id} style={{ gap: 4, paddingVertical: 8 }}>
              <Text>{asset.name}</Text>
              <Text>{asset.detail}</Text>
              {warning ? (
                <Text accessibilityLabel={`${asset.name} ${TIGHT_RAM}`}>
                  {warning}
                </Text>
              ) : null}
              <NativeButton
                accessibilityLabel={
                  confirming
                    ? `Confirm download ${asset.name}`
                    : `Download ${asset.name}`
                }
                disabled={downloaded}
                onPress={() =>
                  apply({
                    type: "download",
                    id: asset.id,
                    ramGb,
                    confirmed: warning === null || confirming,
                  })
                }
              >
                {downloaded
                  ? "Downloaded"
                  : confirming
                    ? "Download anyway"
                    : "Download"}
              </NativeButton>
            </View>
          );
        })}
      </NativeSurface>
    );

  if (page === "expressions")
    return (
      <NativeSurface
        accessibilityLabel="Expression prompts"
        style={surfaceSpacing}
      >
        <NativeButton
          accessibilityLabel="Back to image generation"
          onPress={() => setPage("home")}
        >
          Back
        </NativeButton>
        <Text variant="titleMedium">Expression prompts</Text>
        <Text>{EXPRESSION_INTRO}</Text>
        {TEMPLATE_IDS.map((id) => (
          <TemplateField
            key={id}
            id={id}
            value={form.templates[id]}
            onChange={(text) => apply({ type: "template", id, text })}
            onReset={() => apply({ type: "reset-template", id })}
          />
        ))}
      </NativeSurface>
    );

  const showServer = form.backend === "a1111" || form.backend === "comfyui";

  return (
    <NativeSurface accessibilityLabel="Image generation" style={surfaceSpacing}>
      <Text variant="titleMedium">Image Generation</Text>
      <SettingSwitch
        label={ENABLE_TITLE}
        subtitle={ENABLE_SUBTITLE}
        value={props.enabled}
        onValueChange={props.onEnabled}
      />
      <Tappable
        accessibilityRole="button"
        accessibilityLabel={GALLERY_ROW_TITLE}
        onPress={() => setPage("gallery")}
      >
        <Text variant="titleSmall">{GALLERY_ROW_TITLE}</Text>
        <Text>{GALLERY_ROW_SUBTITLE}</Text>
      </Tappable>
      <Text variant="titleSmall">{ON_DEVICE_SECTION}</Text>
      {device.visible ? (
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={ON_DEVICE_TITLE}
          onPress={() => setPage("device")}
        >
          <Text variant="titleSmall">{ON_DEVICE_TITLE}</Text>
          <Text>{ON_DEVICE_SUBTITLE}</Text>
        </Tappable>
      ) : (
        <Text accessibilityLabel={device.sentence}>{device.sentence}</Text>
      )}
      <Text variant="titleSmall">Backend</Text>
      <NativeDropdown
        label="Image generation backend"
        value={form.backend}
        options={backendChoices(props.platform).map((backend) => ({
          value: backend.id,
          label: backend.label,
        }))}
        onChange={(value) =>
          apply({
            type: "backend",
            backend: value as ImageForm["backend"],
            platform: props.platform,
          })
        }
      />
      <Text>{BACKEND_HELP}</Text>
      <Text>{controls.note}</Text>
      {showServer ? (
        <View style={{ gap: 8 }}>
          <Text variant="titleSmall">Server Connection</Text>
          <NativeInput
            accessibilityLabel="Server URL"
            label="Server URL"
            value={form.url}
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={(url) => apply({ type: "url", url })}
          />
          <NativeButton accessibilityLabel="Test" onPress={testServer}>
            Test
          </NativeButton>
          <NativeButton
            accessibilityLabel="Find on network"
            onPress={findServer}
          >
            Find on network
          </NativeButton>
          {form.testMessage !== "" ? (
            <Text accessibilityLabel="Server test result">
              {form.testMessage}
            </Text>
          ) : null}
          {form.findMessage !== "" ? <Text>{form.findMessage}</Text> : null}
        </View>
      ) : null}
      <Text variant="titleSmall">Prompt Options</Text>
      <NativeInput
        accessibilityLabel="Image prompt style"
        label="Image prompt style"
        value={form.promptStyle}
        multiline
        onChangeText={(text) => apply({ type: "style", text })}
      />
      <Text accessibilityLabel="Image prompt style count">
        {promptStyleCount(form.promptStyle)}
      </Text>
      <Text>{PROMPT_STYLE_HELP}</Text>
      <NativeButton
        accessibilityLabel="Reset prompt style to default"
        onPress={() => apply({ type: "reset-style" })}
      >
        Reset to default
      </NativeButton>
      <Tappable
        accessibilityRole="button"
        accessibilityLabel="Expression prompts"
        onPress={() => setPage("expressions")}
      >
        <Text variant="titleSmall">Expression prompts</Text>
        <Text>
          Instructions used to generate expressions, poses and outfits.
        </Text>
      </Tappable>
      <SettingSwitch
        label={REVIEW_TITLE}
        subtitle={REVIEW_SUBTITLE}
        value={props.promptReview}
        onValueChange={props.onPromptReview}
      />
      <SettingSwitch
        label={AUTO_TITLE}
        subtitle={AUTO_SUBTITLE}
        value={props.autoGenerate}
        onValueChange={props.onAutoGenerate}
      />
      <Tappable
        accessibilityRole="button"
        accessibilityLabel={PARAMETERS_TITLE}
        onPress={() => setParametersOpen((open) => !open)}
      >
        <Text variant="titleSmall">{PARAMETERS_TITLE}</Text>
        <Text>{PARAMETERS_SUBTITLE}</Text>
      </Tappable>
      {parametersOpen ? (
        <View style={{ gap: 8 }}>
          <Text>{controls.note}</Text>
          {controls.workflow ? (
            <NativeDropdown
              label="ComfyUI workflow"
              value={form.workflowName}
              options={
                props.workflows.length === 0
                  ? [{ value: form.workflowName, label: form.workflowName }]
                  : props.workflows.map((workflow) => ({
                      value: workflow.name,
                      label: workflow.name,
                    }))
              }
              onChange={(name) => apply({ type: "workflow", name })}
            />
          ) : null}
          {form.backend === "comfyui" ? (
            <View
              accessibilityLabel="AUTOMATIC1111 sampler block"
              accessibilityState={{ disabled: true }}
            >
              <ParameterFields
                form={form}
                apply={apply}
                knobs={backendControls("a1111").knobs}
                inactive
              />
            </View>
          ) : (
            <ParameterFields
              form={form}
              apply={apply}
              knobs={controls.knobs}
              inactive={false}
            />
          )}
          <NativeButton
            accessibilityLabel="Reset to Defaults"
            onPress={() => apply({ type: "reset-parameters" })}
          >
            Reset to Defaults
          </NativeButton>
        </View>
      ) : null}
    </NativeSurface>
  );
}

function SettingSwitch(props: {
  label: string;
  subtitle: string;
  value: boolean;
  disabled?: boolean;
  onValueChange(value: boolean): void;
}) {
  return (
    <View style={{ gap: 2 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <Text variant="titleSmall" style={{ flex: 1 }}>
          {props.label}
        </Text>
        <Switch
          accessibilityLabel={props.label}
          accessibilityState={{ disabled: props.disabled === true }}
          disabled={props.disabled === true}
          value={props.value}
          onValueChange={props.onValueChange}
        />
      </View>
      <Text>{props.subtitle}</Text>
    </View>
  );
}

function TemplateField(props: {
  id: TemplateId;
  value: string;
  onChange(text: string): void;
  onReset(): void;
}) {
  return (
    <View style={{ gap: 4 }}>
      <NativeInput
        accessibilityLabel={TEMPLATE_LABELS[props.id]}
        label={TEMPLATE_LABELS[props.id]}
        value={props.value}
        multiline
        onChangeText={props.onChange}
      />
      <Text accessibilityLabel={`${TEMPLATE_LABELS[props.id]} count`}>
        {templateCount(props.value)}
      </Text>
      <NativeButton
        accessibilityLabel={`Reset ${TEMPLATE_LABELS[props.id]}`}
        onPress={props.onReset}
      >
        Reset to default
      </NativeButton>
    </View>
  );
}

function ParameterFields(props: {
  form: ImageForm;
  apply(action: Parameters<typeof reduceImageForm>[1]): void;
  knobs: readonly string[];
  inactive: boolean;
}) {
  const parameters = props.form.parameters;
  const show = (knob: string) => props.knobs.includes(knob);
  const setNumber = (
    key: "steps" | "cfgScale" | "width" | "height" | "seed" | "batchSize",
    text: string,
  ) => {
    if (text.trim() === "" || text === "-") return;
    const value = Number(text);
    if (!Number.isFinite(value)) return;
    props.apply({ type: "parameters", patch: { [key]: value } });
  };
  return (
    <View style={{ gap: 8 }}>
      {show("negative") ? (
        <NativeInput
          accessibilityLabel="Negative Prompt"
          label="Negative Prompt"
          value={parameters.negativePrompt}
          editable={!props.inactive}
          multiline
          onChangeText={(negativePrompt) =>
            props.apply({ type: "parameters", patch: { negativePrompt } })
          }
        />
      ) : null}
      {show("steps") ? (
        <NativeInput
          accessibilityLabel="Steps"
          label="Steps"
          value={String(parameters.steps)}
          editable={!props.inactive}
          keyboardType="number-pad"
          onChangeText={(text) => setNumber("steps", text)}
        />
      ) : null}
      {show("cfg") ? (
        <NativeInput
          accessibilityLabel="CFG Scale"
          label="CFG Scale"
          value={
            Number.isInteger(parameters.cfgScale)
              ? parameters.cfgScale.toFixed(1)
              : String(parameters.cfgScale)
          }
          editable={!props.inactive}
          keyboardType="decimal-pad"
          onChangeText={(text) => setNumber("cfgScale", text)}
        />
      ) : null}
      {show("size") ? (
        <View style={{ gap: 8 }}>
          <NativeInput
            accessibilityLabel="Width"
            label="Width"
            value={String(parameters.width)}
            editable={!props.inactive}
            keyboardType="number-pad"
            onChangeText={(text) => setNumber("width", text)}
          />
          <NativeInput
            accessibilityLabel="Height"
            label="Height"
            value={String(parameters.height)}
            editable={!props.inactive}
            keyboardType="number-pad"
            onChangeText={(text) => setNumber("height", text)}
          />
        </View>
      ) : null}
      {show("seed") ? (
        <NativeInput
          accessibilityLabel="Seed (−1 = random)"
          label="Seed (−1 = random)"
          value={String(parameters.seed)}
          editable={!props.inactive}
          onChangeText={(text) => setNumber("seed", text)}
        />
      ) : null}
      {show("batch") ? (
        <NativeInput
          accessibilityLabel="Batch Size"
          label="Batch Size"
          value={String(parameters.batchSize)}
          editable={!props.inactive}
          keyboardType="number-pad"
          onChangeText={(text) => setNumber("batchSize", text)}
        />
      ) : null}
      {show("sampler") ? (
        <NativeDropdown
          label="Sampler"
          value={parameters.sampler}
          disabled={props.inactive}
          options={[{ value: "Euler a", label: "Euler a" }]}
          onChange={(sampler) =>
            props.apply({ type: "parameters", patch: { sampler } })
          }
        />
      ) : null}
      {show("scheduler") ? (
        <NativeDropdown
          label="Scheduler"
          value={parameters.scheduler}
          disabled={props.inactive}
          options={[{ value: "Automatic", label: "Automatic" }]}
          onChange={(scheduler) =>
            props.apply({ type: "parameters", patch: { scheduler } })
          }
        />
      ) : null}
      {show("faces") ? (
        <SettingSwitch
          label="Restore Faces"
          subtitle="Fix faces in generated images."
          value={parameters.restoreFaces}
          disabled={props.inactive}
          onValueChange={(restoreFaces) =>
            props.apply({ type: "parameters", patch: { restoreFaces } })
          }
        />
      ) : null}
      {show("tiling") ? (
        <SettingSwitch
          label="Tiling"
          subtitle="Generate seamless tileable textures."
          value={parameters.tiling}
          disabled={props.inactive}
          onValueChange={(tiling) =>
            props.apply({ type: "parameters", patch: { tiling } })
          }
        />
      ) : null}
    </View>
  );
}
