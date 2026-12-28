import { useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import {
  Checkbox,
  Dialog,
  Portal,
  Searchbar,
  Text,
  TextInput,
} from "react-native-paper";
import { MemoryJobStore } from "@locallab/storage/jobs/memory-store";
import {
  appleModelCard,
  browseRowsFromCatalog,
  catalogViewDefaults,
  defaultHuggingFaceBrowseFilters,
  engineChoices,
  engineSubtitle,
  filterHuggingFaceBrowse,
  formatByteSize,
  groupModelsByFamily,
  ramStatusLine,
  searchCatalog,
  selectOnDeviceEngine,
  variantBadgeLabels,
  type AppleModelFacts,
  type CatalogModel,
  type OnDeviceEngine,
} from "@locallab/models/catalog";
import { ramDownloadAdvice } from "@locallab/models/fit";
import {
  unloadOnDeviceModel,
  type ModelLifecycle,
  type OnDeviceLoad,
} from "@locallab/models/imports";
import {
  NativeButton,
  NativeSurface,
  useWorkspaceLayout,
  VisibleSegmentedButtons as SegmentedButtons,
} from "@locallab/ui/primitives";
import { downloadLocalModel } from "../../platform/model-download";
import { describeError } from "../diagnostics/errors";
import { ErrorNotice } from "../diagnostics/error-notice";
import { readModelDeviceFacts } from "./device-facts";
import { fileSizeBytes, importGgufFile, importMlxFiles } from "./import-device";
import type { ModelsChrome } from "./language";
import {
  cancelPastedLink,
  newPasteIdentity,
  queuePastedLink,
} from "./paste-link";
import { useAnnouncedState } from "../feedback/notice";

export function OnDeviceCatalogPanel(props: {
  models: readonly CatalogModel[];
  lifecycle: {
    getAll(): readonly ModelLifecycle[];
    set(value: ModelLifecycle): void;
  };
  chrome: ModelsChrome;
  selectionLabel: string;
  appleModel?: AppleModelFacts | null;
  onSelect(id: string, label: string): void | Promise<void>;
}) {
  const { phone } = useWorkspaceLayout();
  const device = useMemo(() => readModelDeviceFacts(), []);
  const jobs = useRef(new MemoryJobStore());
  const [engine, setEngine] = useState<OnDeviceEngine>("gguf");
  const [load, setLoad] = useState<OnDeviceLoad>({
    modelId: null,
    reloadOnNextSend: false,
  });
  const [unloadMessage, setUnloadMessage] = useAnnouncedState("");
  const [query, setQuery] = useState("");
  const [downloadedOnly, setDownloadedOnly] = useState(
    catalogViewDefaults.downloadedOnly,
  );
  const [group, setGroup] = useState(catalogViewDefaults.group);
  const [format, setFormat] = useState<"all" | "gguf" | "mlx">(
    catalogViewDefaults.format,
  );
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const [notice, setNotice] = useAnnouncedState("");
  const [error, setError] = useAnnouncedState("", "error");
  const [hfOpen, setHfOpen] = useState(false);
  const [hfTab, setHfTab] = useState<"browse" | "paste">("browse");
  const [hfQuery, setHfQuery] = useState("");
  const [filters, setFilters] = useState(defaultHuggingFaceBrowseFilters);
  const [link, setLink] = useState("");
  const [pasted, setPasted] = useState<{
    jobId: string;
    file: string;
    status: "queued" | "canceled";
  } | null>(null);
  const chrome = props.chrome;
  const activeEngine = selectOnDeviceEngine(engine, {
    appleSilicon: device.appleSilicon,
  });
  const entries = props.lifecycle.getAll();
  const downloadedIds = new Set(
    entries
      .filter((entry) => entry.downloaded || entry.imported)
      .map((entry) => entry.modelId),
  );
  const filtered = searchCatalog(
    { schemaVersion: 1, revision: "ui", models: [...props.models] },
    query,
    format === "all" ? {} : { format },
  ).filter((model) => !downloadedOnly || downloadedIds.has(model.id));
  const families = group ? groupModelsByFamily(filtered) : [];
  const known = new Set(props.models.map((model) => model.id));
  const needle = query.trim().toLocaleLowerCase();
  const extras = entries.filter((entry) => {
    if (!entry.downloaded && !entry.imported) return false;
    if (known.has(entry.modelId)) return false;
    if (format === "mlx" && entry.source !== "mlx-import") return false;
    if (format === "gguf" && entry.source === "mlx-import") return false;
    if (needle && !entry.modelId.toLocaleLowerCase().includes(needle))
      return false;
    return true;
  });
  const card = appleModelCard(props.appleModel ?? null);
  const ram = ramStatusLine({
    ramBytes: device.ramBytes,
    mlxReady: device.appleSilicon,
  });
  const browseRows = filterHuggingFaceBrowse(
    browseRowsFromCatalog(props.models),
    filters,
    hfQuery,
  );

  const unload = () => {
    const current = props.lifecycle.getAll().find((entry) => entry.loaded);
    const next = unloadOnDeviceModel({
      modelId: current?.modelId ?? load.modelId,
      reloadOnNextSend: load.reloadOnNextSend,
    });
    if (current) props.lifecycle.set({ ...current, loaded: false });
    setLoad(next);
    setUnloadMessage(
      next.reloadOnNextSend ? chrome.nextLoad : chrome.nothingLoaded,
    );
  };

  const rememberImport = (saved: ModelLifecycle) => {
    props.lifecycle.set(saved);
    setNotice(chrome.importedKept);
  };

  const pickGguf = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["application/octet-stream", "*/*"],
      copyToCacheDirectory: false,
      multiple: false,
    });
    if (picked.canceled) return;
    const asset = picked.assets[0];
    if (!asset) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      rememberImport(await importGgufFile(asset.uri, asset.name));
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Import a GGUF file",
          recovery:
            "Choose a .gguf file and try Import again. The original file is left in place.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  const pickMlx = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["application/json", "application/octet-stream", "*/*"],
      copyToCacheDirectory: false,
      multiple: true,
    });
    if (picked.canceled) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const files: { uri: string; name: string; sizeBytes: number }[] = [];
      for (const asset of picked.assets) {
        files.push({
          uri: asset.uri,
          name: asset.name,
          sizeBytes: await fileSizeBytes(asset.uri, asset.size),
        });
      }
      rememberImport(await importMlxFiles(files, `mlx-${Date.now()}`));
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Import an MLX folder",
          recovery:
            "Choose a folder that contains config.json and at least one .safetensors file. The original files are left in place.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  const download = async (model: CatalogModel) => {
    if (!model.artifact || downloadingId) return;
    setDownloadingId(model.id);
    setNotice("");
    setError("");
    try {
      await downloadLocalModel(model, () => undefined);
      props.lifecycle.set({
        modelId: model.id,
        imported: false,
        downloaded: true,
        selected: false,
        loaded: false,
        source: "catalog",
      });
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Download an on-device model",
          recovery:
            "Check your connection and free storage, then try Download again.",
        }),
      );
    } finally {
      setDownloadingId("");
    }
  };

  const resolveLink = async () => {
    setError("");
    try {
      const queued = await queuePastedLink(
        link.trim(),
        jobs.current,
        newPasteIdentity(`paste:${link.trim()}`),
      );
      setPasted({
        jobId: queued.jobId,
        file: queued.descriptor.file,
        status: "queued",
      });
    } catch (cause) {
      setError(
        describeError(cause, {
          operation: "Paste a Hugging Face link",
          recovery:
            "Paste a public huggingface.co link to a .gguf file. No API key is required.",
        }),
      );
    }
  };

  const cancelLink = async () => {
    if (!pasted || pasted.status !== "queued") return;
    await cancelPastedLink(
      jobs.current,
      pasted.jobId,
      new Date().toISOString(),
    );
    setPasted({ ...pasted, status: "canceled" });
  };

  const variant = (model: CatalogModel) => {
    const bytes = model.sizeBytes ?? model.artifact?.sizeBytes ?? 0;
    const advice = ramDownloadAdvice(bytes, device.ramBytes);
    const inUse =
      props.selectionLabel === model.name || props.selectionLabel === model.id;
    return (
      <NativeSurface
        key={model.id}
        accessibilityLabel={`Catalog model ${model.name}`}
        style={phone ? styles.phoneCard : styles.card}
      >
        <Text variant={phone ? "titleMedium" : "titleSmall"}>{model.name}</Text>
        <Text>
          {model.publisher}
          {bytes > 0 ? ` · ${formatByteSize(bytes)}` : ""}
          {model.formats.length ? ` · ${model.formats.join(", ")}` : ""}
        </Text>
        <Text>
          {variantBadgeLabels(model)
            .map((label) =>
              label === "Reasoning"
                ? chrome.reasoning
                : label === "Images"
                  ? chrome.images
                  : label,
            )
            .join(" · ")}
        </Text>
        {advice.tight ? <Text>{chrome.tightRam}</Text> : null}
        <Text>
          License: {model.license.name} ({model.license.commercialUse})
        </Text>
        {model.artifact ? (
          <NativeButton
            accessibilityLabel={`Download ${model.name}`}
            disabled={
              busy || downloadingId.length > 0 || downloadedIds.has(model.id)
            }
            onPress={() => void download(model)}
          >
            {downloadedIds.has(model.id) ? chrome.downloaded : chrome.download}
          </NativeButton>
        ) : null}
        <NativeButton
          accessibilityLabel={`Use ${model.name}`}
          disabled={busy || inUse}
          onPress={() => void props.onSelect(model.id, model.name)}
        >
          {inUse ? chrome.inUse : chrome.useModel}
        </NativeButton>
      </NativeSurface>
    );
  };

  return (
    <View style={{ gap: phone ? 16 : 12 }}>
      <Text accessibilityRole="header" variant="titleMedium">
        {chrome.engineChoose}
      </Text>
      <Text accessibilityLabel="Engine">{engineSubtitle(activeEngine)}</Text>
      <View style={styles.row}>
        {engineChoices({ appleSilicon: device.appleSilicon }).map((choice) => (
          <NativeButton
            key={choice.id}
            accessibilityLabel={choice.title}
            accessibilityState={{ selected: activeEngine === choice.id }}
            mode={activeEngine === choice.id ? "contained" : "outlined"}
            onPress={() => setEngine(choice.id)}
          >
            {`${choice.title} · ${choice.detail}`}
          </NativeButton>
        ))}
      </View>
      <Text>{chrome.engineStay}</Text>
      <NativeButton
        accessibilityLabel={chrome.unload}
        textColor="#b3261e"
        disabled={busy}
        onPress={unload}
      >
        {chrome.unload}
      </NativeButton>
      {unloadMessage ? (
        <Text accessibilityLiveRegion="polite">{unloadMessage}</Text>
      ) : null}
      {card ? (
        <NativeSurface
          accessibilityLabel="Apple Intelligence"
          style={phone ? styles.phoneCard : styles.card}
        >
          <Text variant="titleMedium">{card.name}</Text>
          <Text>{card.detail}</Text>
          <NativeButton
            accessibilityLabel="Use Apple Intelligence"
            disabled={!card.usable || props.selectionLabel === card.name}
            onPress={() => void props.onSelect(card.id, card.name)}
          >
            {props.selectionLabel === card.name
              ? chrome.inUse
              : chrome.useModel}
          </NativeButton>
        </NativeSurface>
      ) : null}
      <Text variant="titleMedium">{chrome.browseOnDevice}</Text>
      {ram ? <Text accessibilityLabel="Device memory">{ram}</Text> : null}
      <Searchbar
        role="searchbox"
        accessibilityLabel={chrome.searchDevices}
        placeholder={chrome.searchDevices}
        value={query}
        onChangeText={setQuery}
      />
      <SegmentedButtons
        value={downloadedOnly ? "downloaded" : "all"}
        onValueChange={(value) => setDownloadedOnly(value === "downloaded")}
        buttons={[
          { value: "all", label: chrome.all, accessibilityLabel: chrome.all },
          {
            value: "downloaded",
            label: chrome.downloaded,
            accessibilityLabel: chrome.downloaded,
          },
        ]}
      />
      <Checkbox.Item
        mode="android"
        label={chrome.group}
        status={group ? "checked" : "unchecked"}
        onPress={() => setGroup((value) => !value)}
        accessibilityLabel="Group models by family"
      />
      <SegmentedButtons
        value={format}
        onValueChange={(value) => {
          if (value === "all" || value === "gguf" || value === "mlx")
            setFormat(value);
        }}
        buttons={[
          {
            value: "all",
            label: chrome.all,
            accessibilityLabel: `${chrome.all} formats`,
          },
          { value: "gguf", label: "GGUF", accessibilityLabel: "GGUF" },
          ...(device.appleSilicon
            ? [{ value: "mlx", label: "MLX", accessibilityLabel: "MLX" }]
            : []),
        ]}
      />
      <View style={styles.row}>
        <NativeButton
          accessibilityLabel={chrome.importGguf}
          disabled={busy}
          onPress={() => void pickGguf()}
        >
          {chrome.importGguf}
        </NativeButton>
        {device.appleSilicon ? (
          <NativeButton
            accessibilityLabel={chrome.importMlx}
            disabled={busy}
            onPress={() => void pickMlx()}
          >
            {chrome.importMlx}
          </NativeButton>
        ) : null}
        <NativeButton
          accessibilityLabel={chrome.huggingFace}
          disabled={busy}
          onPress={() => setHfOpen(true)}
        >
          {chrome.huggingFace}
        </NativeButton>
      </View>
      <Text>{chrome.importGgufDetail}</Text>
      {device.appleSilicon ? <Text>{chrome.importMlxDetail}</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
      {error ? <ErrorNotice message={error} /> : null}
      {group
        ? families.map((family) => (
            <View key={family.id} style={{ gap: 8 }}>
              <Text accessibilityRole="header" variant="titleMedium">
                {family.name}
              </Text>
              <Text>
                {family.maker} · {family.count} {chrome.modelsWord}
                {family.sizeLabel ? ` · ${family.sizeLabel}` : ""}
              </Text>
              {family.models.map(variant)}
            </View>
          ))
        : filtered.map(variant)}
      {extras.map((entry) => (
        <NativeSurface
          key={entry.modelId}
          accessibilityLabel={`Downloaded model ${entry.modelId}`}
          style={phone ? styles.phoneCard : styles.card}
        >
          <Text variant="titleSmall">{entry.modelId}</Text>
          <Text>{chrome.downloaded}</Text>
        </NativeSurface>
      ))}
      {hfOpen ? (
        <Portal>
          <Dialog visible onDismiss={() => setHfOpen(false)}>
            <Dialog.Content>
              <View style={{ gap: 12 }}>
                <Text accessibilityRole="header" variant="titleMedium">
                  {chrome.huggingFace}
                </Text>
                <Text>{chrome.noKey}</Text>
                <SegmentedButtons
                  value={hfTab}
                  onValueChange={(value) =>
                    setHfTab(value === "paste" ? "paste" : "browse")
                  }
                  buttons={[
                    {
                      value: "browse",
                      label: chrome.browse,
                      accessibilityLabel: chrome.browse,
                    },
                    {
                      value: "paste",
                      label: chrome.pasteLink,
                      accessibilityLabel: chrome.pasteLink,
                    },
                  ]}
                />
                {hfTab === "browse" ? (
                  <>
                    <Searchbar
                      role="searchbox"
                      accessibilityLabel="Search Hugging Face"
                      placeholder={chrome.searchDevices}
                      value={hfQuery}
                      onChangeText={setHfQuery}
                    />
                    <Checkbox.Item
                      mode="android"
                      label={chrome.compatible}
                      status={filters.compatible ? "checked" : "unchecked"}
                      onPress={() =>
                        setFilters((current) => ({
                          ...current,
                          compatible: !current.compatible,
                        }))
                      }
                      accessibilityLabel={chrome.compatible}
                    />
                    <Checkbox.Item
                      mode="android"
                      label={chrome.chatModels}
                      status={filters.chat ? "checked" : "unchecked"}
                      onPress={() =>
                        setFilters((current) => ({
                          ...current,
                          chat: !current.chat,
                        }))
                      }
                      accessibilityLabel={chrome.chatModels}
                    />
                    {browseRows.map((row) => (
                      <Text key={row.repository}>
                        {row.repository} · {row.author}
                      </Text>
                    ))}
                  </>
                ) : (
                  <>
                    <TextInput
                      accessibilityLabel="Hugging Face URL"
                      label={chrome.pasteLink}
                      value={link}
                      onChangeText={setLink}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <NativeButton
                      accessibilityLabel={chrome.resolveLink}
                      disabled={!link.trim()}
                      onPress={() => void resolveLink()}
                    >
                      {chrome.resolveLink}
                    </NativeButton>
                    {pasted ? (
                      <View style={{ gap: 8 }}>
                        <Text>
                          {pasted.status === "canceled"
                            ? chrome.downloadCanceled
                            : chrome.queuedDownload}
                          {` · ${pasted.file}`}
                        </Text>
                        {pasted.status === "queued" ? (
                          <NativeButton
                            accessibilityLabel={chrome.cancelDownload}
                            onPress={() => void cancelLink()}
                          >
                            {chrome.cancelDownload}
                          </NativeButton>
                        ) : null}
                      </View>
                    ) : null}
                  </>
                )}
                <NativeButton
                  accessibilityLabel="Close Hugging Face"
                  onPress={() => setHfOpen(false)}
                >
                  {chrome.close}
                </NativeButton>
              </View>
            </Dialog.Content>
          </Dialog>
        </Portal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 8 },
  phoneCard: { padding: 18, gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
