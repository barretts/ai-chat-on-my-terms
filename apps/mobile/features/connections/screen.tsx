import {
  DEFAULT_ADVANCED_PREFS,
  loadAdvancedPrefs,
  saveAdvancedPrefs,
  type AdvancedPrefs,
} from "./advanced-prefs";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Keyboard,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SecretStoreError } from "@locallab/security-secrets";
import {
  Dialog,
  Icon,
  Portal,
  Switch,
  Text,
  useTheme,
} from "react-native-paper";
import type { SecretRef } from "@locallab/security-secrets";
import {
  NativeButton,
  NativeInput,
  NativeSurface,
  Tappable,
} from "@locallab/ui-native-primitives";
import {
  getProviderHelp,
  type ConnectionFeatureDependencies,
  type SavedConnection,
  chatConnectionKind,
  chatEndpoint,
  cloudConnectionKind,
  discoverConnections,
  normalizeConnectionHost,
  testConnection,
} from "./index";
import { putProviderCredential } from "../../composition/chat/provider-setup-helpers";
import { describeError } from "../diagnostics/errors";
import { ErrorNotice } from "../diagnostics/error-notice";
import {
  liveActivityEnabled,
  setLiveActivityEnabled,
} from "../live-activity/preference";
import { loadArenaSharing, saveArenaSharing } from "../arena/share";
import { openMobileDatabase } from "../../platform/database-open";
import { isDesktopBridge } from "../../platform/desktop/bridge";
import {
  defaultAdvancedKnobs,
  openRemoteAccess,
  pairingStateLabel,
  setArenaSharing,
  setEmbeddingModel,
  setLiveActivity,
  setSemanticSearch,
  setShowRuntimeInfo,
  shareArenaSpeedResults,
} from "./remote-knobs";
import {
  NO_DEVICE_LINK,
  ON_DEVICE_TARGET,
  addServerSheet,
  applyServerTests,
  canAnswerChats,
  deleteServerConfirmation,
  savedServerNextStep,
  draftForSheetRow,
  hostEditedByPencil,
  targetForRow,
  visibleTarget,
  type AnswerReadiness,
  type DeviceLink,
} from "./servers";
import {
  ADVANCED_DEFAULT,
  closedLinkMessage,
  groupSettingsRows,
  settingsPageTitle,
  settingsRows,
  type SettingsRow,
} from "./settings-root";
import { useAnnouncedState } from "../feedback/notice";

export interface SettingsPage {
  title: string;
  /** Present on every page but the root. */
  back?: () => void;
}

/** Settings root. There is no separate settings screen, so this list is the map. */
export function ConnectionsScreen({
  repository,
  secrets,
  permission,
  probe,
  connectivity,
  discoveryAvailable = true,
  deviceLink = NO_DEVICE_LINK,
  pairing = { paired: false, relayReachable: false },
  embeddingModelId,
  pairingPanel,
  onBack,
  onPage,
  appBar = false,
  startMode,
  onOpenRow,
  onChooseModel,
  modelSelectionLabel,
  personaName,
  imageGeneration,
  readiness,
  onServersChanged,
  testCloud,
}: ConnectionFeatureDependencies & {
  /** Tests a cloud provider through its own adapter; resolves when it answers. */
  testCloud?: (item: SavedConnection) => Promise<void>;
  /** What the chat can answer with; without it the status line only names the checked row. */
  readiness?: AnswerReadiness;
  /** Called after the saved servers or the checked row change. */
  onServersChanged?: () => void;
  deviceLink?: DeviceLink;
  pairing?: { paired: boolean; relayReachable: boolean };
  embeddingModelId?: string | null;
  pairingPanel?: ReactNode;
  onBack?: () => void;
  /** Told which page is showing, and how to step back to the root from it. */
  onPage?: (page: SettingsPage | null) => void;
  /** The host draws the title and a back arrow from onPage, so the page draws neither. */
  appBar?: boolean;
  /** Opens on the Add Server list instead of the Settings root. */
  startMode?: "add";
  onOpenRow?: (id: string) => void;
  /** Opens Model Selection on one saved server; falls back to onOpenRow. */
  onChooseModel?: (connectionId: string) => void;
  modelSelectionLabel?: string;
  personaName?: string;
  imageGeneration?: string;
}) {
  const theme = useTheme();
  const [items, setItems] = useState<SavedConnection[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("openai-compatible");
  const [host, setHost] = useState("");
  const [headerName, setHeaderName] = useState("Authorization");
  const [headerValue, setHeaderValue] = useState("");
  const [headersEnabled, setHeadersEnabled] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [keyStates, setKeyStates] = useState<
    Record<string, "saved" | "unreadable">
  >({});
  const [discoveryHosts, setDiscoveryHosts] = useState("");
  const [results, setResults] = useState<
    Array<{ status: string; host: string; provider?: string }>
  >([]);
  const [message, setMessage] = useAnnouncedState("");
  const [error, setError] = useAnnouncedState("", "error");
  const [advanced, setAdvanced] = useState(ADVANCED_DEFAULT);
  const [activeTarget, setActiveTarget] = useState(ON_DEVICE_TARGET);
  const [serverStatus, setServerStatus] = useState<"Ready" | "Action Required">(
    "Ready",
  );
  const [knobs, setKnobs] = useState(() =>
    setLiveActivity(defaultAdvancedKnobs(), liveActivityEnabled()),
  );
  const [mode, setMode] = useState<
    "root" | "add" | "edit" | "more" | "pairing"
  >(startMode ?? "root");
  const [draftNote, setDraftNote] = useState("");
  const [deleting, setDeleting] = useState<SavedConnection | null>(null);
  const [pairingOpen, setPairingOpen] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const pendingCleanup = useRef(new Map<SecretRef, string>());
  const shareLoaded = useRef(false);
  const prefsLoaded = useRef(false);
  const prefsRef = useRef<AdvancedPrefs>(DEFAULT_ADVANCED_PREFS);
  const reportFailure = (
    cause: unknown,
    operation: string,
    recovery: string,
  ) => {
    const notice = describeError(cause, { operation, recovery });
    setError((current) => (current ? `${current}\n\n${notice}` : notice));
  };
  const reportCleanup = (
    results: PromiseSettledResult<unknown>[],
    refs: readonly string[],
    operation: string,
  ) => {
    for (const [index, result] of results.entries())
      if (result.status === "rejected") {
        const ref = refs[index];
        if (ref) pendingCleanup.current.set(ref as SecretRef, operation);
        reportFailure(
          result.reason,
          operation,
          "The connection change was saved. Use Retry secure cleanup to remove the pending value.",
        );
      }
  };
  useEffect(() => {
    if (!error) return;
    Keyboard.dismiss();
    requestAnimationFrame(() =>
      scroll.current?.scrollTo({ y: 0, animated: true }),
    );
  }, [error]);
  useEffect(() => {
    if (embeddingModelId === undefined) return;
    // The remembered Semantic search choice applies once a model is chosen.
    setKnobs((current) =>
      setSemanticSearch(
        setEmbeddingModel(current, embeddingModelId),
        prefsRef.current.semanticSearch,
      ),
    );
  }, [embeddingModelId]);
  useEffect(() => {
    let mounted = true;
    void openMobileDatabase()
      .then((db) => loadAdvancedPrefs(db))
      .then((saved) => {
        // A choice made before the load finished wins over the stored one.
        if (!mounted || prefsLoaded.current) return;
        prefsLoaded.current = true;
        prefsRef.current = saved;
        setAdvanced(saved.advanced);
        setKnobs((current) =>
          setSemanticSearch(
            setShowRuntimeInfo(current, saved.showRuntimeInfo),
            saved.semanticSearch,
          ),
        );
      })
      .catch(() => {
        prefsLoaded.current = true;
      });
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    let mounted = true;
    void openMobileDatabase()
      .then((db) => loadArenaSharing(db))
      .then((on) => {
        if (!mounted || shareLoaded.current) return;
        shareLoaded.current = true;
        setKnobs((current) => setArenaSharing(current, on).knobs);
      })
      .catch(() => {
        shareLoaded.current = true;
      });
    return () => {
      mounted = false;
    };
  }, []);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const saved = await repository.list();
    const stored = await repository.readActiveTarget();
    const visible = visibleTarget(saved, stored);
    if (visible !== stored) await repository.writeActiveTarget(visible);
    // A saved reference can outlive its value: a browser tab forgets keys on reload.
    const keys: Record<string, "saved" | "unreadable"> = {};
    for (const item of saved) {
      if (!item.credentialRef) continue;
      try {
        await secrets.resolveHeaders(item.host, [
          item.credentialRef as SecretRef,
        ]);
        keys[item.id] = "saved";
      } catch {
        keys[item.id] = "unreadable";
      }
    }
    setItems(saved);
    setKeyStates(keys);
    setActiveTarget(visible);
    onServersChanged?.();
  }, [repository, secrets, onServersChanged]);
  useEffect(() => {
    void reload().catch((cause: unknown) =>
      reportFailure(
        cause,
        "Load saved connections",
        "Reopen Connections and try again.",
      ),
    );
  }, [reload]);

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const pageTitle = settingsPageTitle(mode, selected !== null);
  const toRoot = useCallback(() => {
    setPairingOpen(false);
    setMode("root");
  }, []);
  useEffect(() => {
    onPage?.({
      title: pageTitle,
      ...(mode === "root" ? {} : { back: toRoot }),
    });
    return () => onPage?.(null);
  }, [onPage, pageTitle, mode, toRoot]);
  const beginNew = () => {
    setSelectedId(null);
    setName("");
    setKind("openai-compatible");
    setHost("");
    setHeaderName("Authorization");
    setHeaderValue("");
    setHeadersEnabled(false);
    setApiKey("");
  };
  const edit = (item: SavedConnection) => {
    setSelectedId(item.id);
    setName(item.name);
    setKind(item.kind);
    setHost(item.host);
    setHeaderName("Authorization");
    setHeaderValue("");
    setHeadersEnabled(item.customHeadersEnabled);
    setApiKey("");
  };

  const save = async () => {
    setBusy(true);
    setMessage("");
    setError("");
    let addedRef: SecretRef | null = null;
    let addedKey: SecretRef | null = null;
    const replacedRefs: SecretRef[] = [];
    let saved = false;
    try {
      const cleanHost = normalizeConnectionHost(host);
      // Refuse a cloud address the adapter will not use before storing a key for it.
      chatEndpoint(kind, cleanHost);
      const chatKind = chatConnectionKind(kind);
      let refs = selected?.headerRefs ?? [];
      if (
        selected &&
        selected.host !== cleanHost &&
        (refs.length || selected.credentialRef)
      )
        throw new Error(
          "Remove saved credentials before changing the server host. Credentials are bound to their original host.",
        );
      if (headerValue.trim()) {
        const retained: string[] = [];
        for (const ref of refs) {
          try {
            const existing = await secrets.resolveHeaders(cleanHost, [
              ref as SecretRef,
            ]);
            if (Object.keys(existing).includes(headerName.trim().toLowerCase()))
              replacedRefs.push(ref as SecretRef);
            else retained.push(ref);
          } catch (cause) {
            if (
              Platform.OS === "web" &&
              cause instanceof SecretStoreError &&
              (cause.code === "missing" || cause.code === "host-mismatch")
            )
              replacedRefs.push(ref as SecretRef);
            else throw cause;
          }
        }
        refs = retained;
        addedRef = (
          await secrets.put(cleanHost, headerName.trim(), headerValue.trim())
        ).ref;
      }
      const nextRefs = addedRef ? [...refs, addedRef] : refs;
      if (apiKey.trim()) {
        if (!chatKind)
          throw new Error("This provider type cannot use an API key.");
        addedKey = (
          await putProviderCredential(secrets, chatKind, cleanHost, apiKey)
        ).ref;
      } else if (
        selected?.credentialRef &&
        chatConnectionKind(selected.kind) !== chatKind
      )
        throw new Error(
          "Enter the API key again for the changed provider type. Each provider keeps its key in its own form.",
        );
      const connection = await repository.save({
        ...(selected ? { id: selected.id } : {}),
        name,
        kind,
        host: cleanHost,
        ...(addedKey ? { credentialRef: addedKey } : {}),
        headerRefs: nextRefs,
        customHeadersEnabled: headersEnabled,
      });
      saved = true;
      if (addedKey && selected?.credentialRef)
        replacedRefs.push(selected.credentialRef as SecretRef);
      setSelectedId(connection.id);
      setHost(connection.host);
      setHeaderValue("");
      setApiKey("");
      const cleanup = await Promise.allSettled(
        replacedRefs.map((ref) => secrets.remove(ref)),
      );
      reportCleanup(
        cleanup,
        replacedRefs,
        "Remove replaced connection credentials",
      );
      await reload();
      setMessage(
        selected && chatConnectionKind(selected.kind) !== chatKind
          ? "Connection saved on this device. Choose a model again in Models for the changed provider type."
          : cloudConnectionKind(kind) && !connection.credentialRef
            ? "Connection saved on this device. Enter an API key before chatting with it."
            : selected &&
                selected.host !== connection.host &&
                connection.host.startsWith("http://")
              ? "Connection saved. Use the selected model in Models to authorize the new local HTTP origin for chat."
              : "Connection saved on this device.",
      );
    } catch (cause) {
      for (const ref of [addedRef, addedKey])
        if (ref && !saved)
          await secrets.remove(ref).catch((cleanupCause: unknown) => {
            pendingCleanup.current.set(
              ref,
              "Remove unsaved connection credential",
            );
            reportFailure(
              cleanupCause,
              "Remove unsaved connection credential",
              "The connection was not saved. Use Retry secure cleanup to remove the pending value.",
            );
          });
      reportFailure(
        cause,
        "Save connection",
        "Check the server address, provider, API key and secure header values, then save again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: SavedConnection) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await repository.delete(item.id);
      if (selectedId === item.id) beginNew();
      const refs = [
        ...item.headerRefs,
        ...(item.credentialRef ? [item.credentialRef] : []),
      ];
      const cleanup = await Promise.allSettled(
        refs.map((ref) => secrets.remove(ref as SecretRef)),
      );
      reportCleanup(cleanup, refs, "Remove deleted connection credentials");
      await reload();
      setMessage(`${item.name} deleted.`);
    } catch (cause) {
      reportFailure(
        cause,
        "Delete connection",
        "Check the saved connection list before retrying. Conversations are kept.",
      );
    } finally {
      setBusy(false);
    }
  };

  const removeKey = async (item: SavedConnection) => {
    if (!item.credentialRef) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await repository.save({
        id: item.id,
        name: item.name,
        kind: item.kind,
        host: item.host,
        credentialRef: null,
      });
      const refs = [item.credentialRef];
      const cleanup = await Promise.allSettled(
        refs.map((ref) => secrets.remove(ref as SecretRef)),
      );
      reportCleanup(cleanup, refs, "Remove saved API key");
      await reload();
      setApiKey("");
      setMessage("API key removed from this device.");
    } catch (cause) {
      reportFailure(
        cause,
        "Remove saved API key",
        "Try removing the API key again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const clearHeaders = async (item: SavedConnection) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await repository.save({
        id: item.id,
        name: item.name,
        kind: item.kind,
        host: item.host,
        credentialRef: item.credentialRef,
        headerRefs: [],
        customHeadersEnabled: false,
      });
      const cleanup = await Promise.allSettled(
        item.headerRefs.map((ref) => secrets.remove(ref as SecretRef)),
      );
      reportCleanup(
        cleanup,
        item.headerRefs,
        "Remove saved custom header values",
      );
      await reload();
      setHeadersEnabled(false);
      setMessage("Custom header references removed from this connection.");
    } catch (cause) {
      reportFailure(
        cause,
        "Remove connection custom headers",
        "Try removing the saved headers again, then enter any replacement values.",
      );
    } finally {
      setBusy(false);
    }
  };

  const move = async (item: SavedConnection, delta: -1 | 1) => {
    const index = items.findIndex((candidate) => candidate.id === item.id);
    const other = items[index + delta];
    if (!other) return;
    const ids = items.map((candidate) => candidate.id);
    [ids[index], ids[index + delta]] = [ids[index + delta]!, ids[index]!];
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await repository.reorder(ids);
      await reload();
    } catch (cause) {
      reportFailure(
        cause,
        "Reorder saved connections",
        "Try moving the connection again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const discover = async () => {
    setBusy(true);
    setMessage("");
    setError("");
    setResults([]);
    try {
      const hosts = discoveryHosts
        .split(/[\n, ]+/)
        .map((value) => value.trim())
        .filter(Boolean);
      const found = await discoverConnections(hosts, permission, probe);
      setResults(found);
      if (found.every((result) => result.status === "not-found")) {
        reportFailure(
          new Error(
            `No compatible server responded at ${found.map((result) => result.host).join(", ")}.`,
          ),
          "Discover entered local servers",
          "Check the host addresses, server LAN access and Local Network permission, then try again.",
        );
        return;
      }
      setMessage(
        found.some((result) => result.status === "auth-required")
          ? "Some servers require authentication. They are discoverable; add them manually and configure credentials after saving."
          : `${found.length} host(s) checked. No credentials were sent during discovery.`,
      );
    } catch (cause) {
      reportFailure(
        cause,
        "Discover entered local servers",
        "Check the entered addresses and Local Network permission, then try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  /** A cloud provider is tested through its own adapter; a failure throws with the reason. */
  const testCloudProvider = async (
    item: SavedConnection,
  ): Promise<"connected"> => {
    if (!testCloud)
      throw new Error("Cloud providers cannot be tested from this screen.");
    await testCloud(item);
    return "connected";
  };

  const check = async (item: SavedConnection) => {
    setBusy(true);
    setError("");
    setMessage("Testing connection…");
    try {
      let observed: { status: number; finalUrl: string } | undefined;
      const result = cloudConnectionKind(item.kind)
        ? await testCloudProvider(item)
        : await testConnection({
            connection: item,
            secrets,
            request: {
              request: async (url, headers, signal) => {
                observed = await connectivity.request(url, headers, signal);
                return observed;
              },
            },
          });
      if (result === "connected") {
        setMessage("Connection succeeded.");
        if (item.id === activeTarget) setServerStatus("Ready");
      } else {
        setMessage("");
        setServerStatus("Action Required");
        reportFailure(
          new Error(
            `The request to ${item.host}/v1/models ${observed ? `returned HTTP ${observed.status} (final URL: ${observed.finalUrl})` : "returned no response details"}. ${result === "auth-required" ? "Authentication is required." : "The connection or redirect check failed."}`,
          ),
          "Test saved connection",
          "Check the host, server status, credentials, custom-header switch and network permissions, then test again.",
        );
      }
    } catch (cause) {
      setMessage("");
      setServerStatus("Action Required");
      reportFailure(
        cause,
        "Test saved connection",
        cloudConnectionKind(item.kind)
          ? "Check the API key and your network, then test again."
          : "Check the host, secure credentials and network permission, then test again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const testAll = async () => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const probed: { id: string; ok: boolean }[] = [];
      for (const item of items) {
        try {
          const result = cloudConnectionKind(item.kind)
            ? await testCloudProvider(item)
            : await testConnection({
                connection: item,
                secrets,
                request: {
                  request: async (url, headers, signal) =>
                    connectivity.request(url, headers, signal),
                },
              });
          probed.push({ id: item.id, ok: result === "connected" });
        } catch {
          probed.push({ id: item.id, ok: false });
        }
      }
      const next = applyServerTests({
        checkedTarget: activeTarget,
        results: probed,
      });
      setServerStatus(next.status);
      const reachable = probed.filter((entry) => entry.ok).length;
      setMessage(
        probed.length === 0
          ? "No servers to test. New messages use this device."
          : `Tested ${probed.length} ${probed.length === 1 ? "server" : "servers"}: ${reachable} reachable, ${probed.length - reachable} not. Status: ${next.status}.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const choose = async (rowId: string) => {
    const target = targetForRow(rowId);
    if (!target) return;
    setBusy(true);
    setError("");
    try {
      await repository.writeActiveTarget(target);
      setActiveTarget(target);
      onServersChanged?.();
    } catch (cause) {
      reportFailure(
        cause,
        "Choose the server for new messages",
        "Try the checked row again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const pencil = (rowId: string) => {
    if (rowId === "on-device") {
      setDraftNote("");
      setMessage(
        "TODO: there is nothing to edit here yet. The on-device engine is fixed to GGUF. Needed: an on-device engine page (engine, context size, GPU layers), or remove this Edit button.",
      );
      return;
    }
    const target = targetForRow(rowId);
    if (!target) return;
    const editedHost = hostEditedByPencil(items, target);
    const item = items.find((entry) => entry.id === target);
    if (!item || editedHost === null) return;
    edit(item);
    setDraftNote("");
    setMode("edit");
  };

  const pickKind = (rowId: string) => {
    const draft = draftForSheetRow(rowId);
    const sheet = addServerSheet(deviceLink);
    beginNew();
    setName(draft.name);
    setKind(draft.kind);
    setHost(draft.host);
    setDraftNote(
      draft.transport === "usb"
        ? sheet.usbExplanation
        : draft.transport === "cloud"
          ? "Enter your API key below. It stays on this device and is sent only to this provider."
          : "",
    );
    setMode("edit");
  };

  // Advanced, Show runtime info and Semantic search are remembered together.
  const rememberPrefs = (patch: Partial<AdvancedPrefs>) => {
    prefsLoaded.current = true;
    prefsRef.current = { ...prefsRef.current, ...patch };
    const next = prefsRef.current;
    void openMobileDatabase()
      .then((db) => saveAdvancedPrefs(db, next))
      .catch((cause: unknown) =>
        reportFailure(cause, "Save settings choice", "Turn the switch again."),
      );
  };
  const changeAdvanced = (on: boolean) => {
    setAdvanced(on);
    rememberPrefs({ advanced: on });
  };

  const changeSwitch = (id: string, on: boolean) => {
    setKnobs((current) => {
      if (id === "runtime-info") {
        rememberPrefs({ showRuntimeInfo: on });
        return setShowRuntimeInfo(current, on);
      }
      if (id === "live-activity") {
        void setLiveActivityEnabled(on).catch((cause: unknown) =>
          reportFailure(cause, "Save Live Activity", "Turn the switch again."),
        );
        return setLiveActivity(current, on);
      }
      if (id === "semantic-search") {
        const next = setSemanticSearch(current, on);
        rememberPrefs({ semanticSearch: next.semanticSearch });
        return next;
      }
      if (id === "arena-share") {
        shareLoaded.current = true;
        const next = setArenaSharing(current, on);
        shareArenaSpeedResults(next.knobs);
        void openMobileDatabase()
          .then((db) => saveArenaSharing(db, next.knobs.shareArenaResults))
          .catch((cause: unknown) =>
            reportFailure(
              cause,
              "Save Arena sharing",
              "Turn Share Arena speed results again.",
            ),
          );
        return next.knobs;
      }
      return current;
    });
  };

  const openHref = (href: string) => {
    void Linking.openURL(href).catch(() => {
      setMessage("Could not open that link.");
    });
  };

  const pressButton = (row: SettingsRow) => {
    if (row.id === "test-servers") {
      void testAll();
      return;
    }
    if (row.id === "more-servers") {
      setMode("more");
      return;
    }
    if (row.id === "add-server") {
      setMode("add");
      return;
    }
    if (row.id === "remote-access") {
      setPairingOpen(false);
      setMode("pairing");
      return;
    }
    onOpenRow?.(row.id);
  };

  const retryCleanup = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      for (const [ref, operation] of pendingCleanup.current) {
        try {
          await secrets.remove(ref);
          pendingCleanup.current.delete(ref);
        } catch (cause) {
          reportFailure(
            cause,
            operation,
            "Use Retry secure cleanup again. Inspect the trace log if secure storage remains unavailable.",
          );
        }
      }
      if (!pendingCleanup.current.size)
        setMessage("Pending secure values removed.");
    } finally {
      setBusy(false);
    }
  };
  const help = getProviderHelp(kind);
  const tabOnlyKeys = Platform.OS === "web" && !isDesktopBridge();
  const keyState = selected?.credentialRef
    ? (keyStates[selected.id] ?? "saved")
    : "none";
  const keyNote =
    keyState === "saved"
      ? "An API key is saved for this connection. Enter a new one to replace it."
      : keyState === "unreadable"
        ? tabOnlyKeys
          ? "The API key is no longer in this tab. Enter it again."
          : "The saved API key could not be read from secure storage. Enter it again."
        : `${cloudConnectionKind(kind) ? "Required." : "Only if your server asks for one."} ${
            tabOnlyKeys
              ? "In a browser the key is kept in memory for this tab only; enter it again after reloading."
              : "The key is kept in this device's secure storage, not in the app's database."
          }`;
  const rows = settingsRows({
    advanced,
    status: serverStatus,
    connections: items.map((item) => ({
      id: item.id,
      name: item.name,
      host: item.host,
      kind: item.kind,
      key: item.credentialRef ? (keyStates[item.id] ?? "saved") : "none",
    })),
    checkedTarget: activeTarget,
    ...(readiness ? { readiness } : {}),
    knobs,
    ...(modelSelectionLabel ? { modelSelectionLabel } : {}),
    ...(personaName ? { personaName } : {}),
    ...(imageGeneration ? { imageGeneration } : {}),
  });
  const nextStep =
    mode === "edit" && selected && onOpenRow
      ? savedServerNextStep({
          connection: {
            id: selected.id,
            name: selected.name,
            kind: selected.kind,
            key: selected.credentialRef
              ? (keyStates[selected.id] ?? "saved")
              : "none",
          },
          readiness,
        })
      : null;
  const deleteCopy = deleting
    ? deleteServerConfirmation({
        name: deleting.name,
        hasKey: deleting.credentialRef !== null,
        hasHeaders: deleting.headerRefs.length > 0,
        modelId: readiness?.serverModels[deleting.id],
      })
    : null;
  const guest = rows.find((row) => row.id === "guest");
  const footer = rows.filter((row) => row.section === "footer");
  const sheet = addServerSheet(deviceLink);
  const pairingView = openRemoteAccess(pairing);
  const quiet = { color: theme.colors.onSurfaceVariant };
  const accent = { color: theme.colors.primary };
  /** One provider in the Add Server list: the whole row is the target. */
  const addRow = (
    id: Parameters<typeof pickKind>[0],
    title: string,
    detail: string,
  ) => (
    <Tappable
      key={id}
      accessibilityRole="button"
      accessibilityLabel={`Add ${title}`}
      accessibilityHint={detail}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={() => pickKind(id)}
      style={({ pressed }) => [
        styles.navRow,
        (pressed || busy) && styles.dimmed,
      ]}
    >
      <View style={styles.grow}>
        <Text variant="titleMedium">{title}</Text>
        <Text style={quiet}>{detail}</Text>
      </View>
      <Icon
        source="chevron-right"
        size={20}
        color={theme.colors.onSurfaceVariant}
      />
    </Tappable>
  );
  const renderRow = (row: SettingsRow) => {
    if (row.role === "header")
      return (
        <Text
          key={row.id}
          accessibilityRole="header"
          variant="labelLarge"
          style={[styles.sectionLabel, quiet]}
        >
          {row.title}
        </Text>
      );
    if (row.role === "check")
      return (
        <View key={row.id} style={styles.row}>
          <Tappable
            accessibilityRole="radio"
            accessibilityLabel={`Use ${row.title}`}
            accessibilityState={{ selected: row.checked === true }}
            disabled={busy}
            onPress={() => void choose(row.id)}
            style={styles.check}
          >
            <Text>{row.checked ? "✓" : "○"}</Text>
          </Tappable>
          <View style={styles.grow}>
            <Text variant="titleMedium">{row.title}</Text>
            {row.subtitle ? <Text style={quiet}>{row.subtitle}</Text> : null}
          </View>
          {row.editable ? (
            <NativeButton
              compact
              accessibilityLabel={`Edit ${row.title}`}
              disabled={busy}
              onPress={() => pencil(row.id)}
            >
              Edit
            </NativeButton>
          ) : null}
        </View>
      );
    if (row.role === "switch")
      return (
        <View key={row.id} style={styles.row}>
          <View style={styles.grow}>
            <Text>{row.title}</Text>
            {row.subtitle ? <Text style={quiet}>{row.subtitle}</Text> : null}
          </View>
          <Switch
            accessibilityLabel={row.title}
            value={row.switchOn === true}
            disabled={busy || row.switchDisabled === true}
            onValueChange={(on) => changeSwitch(row.id, on)}
          />
        </View>
      );
    if (row.role === "button" || row.role === "link")
      return (
        <Tappable
          key={row.id}
          accessibilityRole="button"
          accessibilityLabel={row.title}
          {...(row.subtitle ? { accessibilityHint: row.subtitle } : {})}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => {
            if (row.role === "button") pressButton(row);
            else if (row.href) openHref(row.href);
            else {
              setMessage(
                closedLinkMessage(row.id) ||
                  `TODO: “${row.title}” does not open anything yet. Needed: a destination for this row, or remove it.`,
              );
            }
          }}
          style={({ pressed }) => [
            styles.navRow,
            (pressed || busy) && styles.dimmed,
          ]}
        >
          <View style={styles.grow}>
            <Text variant="titleMedium" style={accent}>
              {row.title}
            </Text>
            {row.subtitle ? <Text style={quiet}>{row.subtitle}</Text> : null}
          </View>
          {row.role === "link" && row.href ? (
            <Icon
              source="open-in-new"
              size={18}
              color={theme.colors.onSurfaceVariant}
            />
          ) : row.role === "button" && row.subtitle ? (
            <Icon
              source="chevron-right"
              size={20}
              color={theme.colors.onSurfaceVariant}
            />
          ) : null}
        </Tappable>
      );
    return (
      <View
        key={row.id}
        accessibilityLabel={
          row.value ? `${row.title}, ${row.value}` : row.title
        }
      >
        <Text>{row.title}</Text>
        {row.value ? <Text style={quiet}>{row.value}</Text> : null}
        {row.subtitle ? <Text style={quiet}>{row.subtitle}</Text> : null}
      </View>
    );
  };
  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.page}
    >
      {error ? <ErrorNotice message={error} /> : null}
      {pendingCleanup.current.size ? (
        <NativeButton
          accessibilityLabel="Retry secure cleanup"
          disabled={busy}
          onPress={() => void retryCleanup()}
        >
          Retry secure cleanup
        </NativeButton>
      ) : null}
      {!appBar && (mode !== "root" || onBack) ? (
        <NativeButton
          accessibilityLabel={mode === "root" ? "Back" : "Back to settings"}
          disabled={busy}
          onPress={() => {
            if (mode === "root") onBack?.();
            else toRoot();
          }}
        >
          {mode === "root" ? "Back" : "Back to settings"}
        </NativeButton>
      ) : null}
      {!appBar ? (
        <Text accessibilityRole="header" variant="headlineMedium">
          {pageTitle}
        </Text>
      ) : null}
      {mode === "root" && guest ? (
        <View accessibilityLabel="Guest, Not signed in">
          <Text>{guest.title}</Text>
          {guest.subtitle ? <Text style={quiet}>{guest.subtitle}</Text> : null}
        </View>
      ) : null}
      {mode === "root" ? (
        <View style={styles.row}>
          <Text style={styles.grow}>Advanced</Text>
          <Switch
            accessibilityLabel="Advanced"
            value={advanced}
            onValueChange={changeAdvanced}
            disabled={busy}
          />
        </View>
      ) : null}
      {mode === "add" ? (
        <NativeSurface accessibilityLabel="Add server" style={styles.card}>
          <Text accessibilityRole="header" variant="titleLarge">
            {sheet.title}
          </Text>
          {sheet.activeLink ? (
            <Text accessibilityLabel="Active link">{sheet.activeLink}</Text>
          ) : null}
          <Text accessibilityRole="header" variant="titleMedium">
            {sheet.localHeading}
          </Text>
          {sheet.local.map((row) =>
            addRow(
              row.id,
              row.title,
              row.transport === "usb" ? sheet.usbExplanation : row.detail,
            ),
          )}
          <Text style={quiet}>{sheet.remoteExplanation}</Text>
          <Text accessibilityRole="header" variant="titleMedium">
            {sheet.cloudHeading}
          </Text>
          {sheet.cloud.map((row) => addRow(row.id, row.title, row.detail))}
        </NativeSurface>
      ) : null}
      {mode === "pairing" ? (
        <NativeSurface accessibilityLabel="Remote pairing" style={styles.card}>
          <Text
            accessibilityLabel={`Pairing ${pairingStateLabel(pairingView.state)}`}
          >
            {pairingStateLabel(pairingView.state)}
          </Text>
          <Text accessibilityLabel="Pairing diagram">
            {pairingView.diagram.join(" — ")}
          </Text>
          <Text>{pairingView.body}</Text>
          <View style={styles.row}>
            <NativeButton
              accessibilityLabel="Pair"
              disabled={busy}
              onPress={() => {
                if (!pairingPanel) {
                  setMessage(
                    "TODO: pairing cannot start from this page yet. Needed: pass the Remote Access pairing screen into Settings as its pairing panel.",
                  );
                  return;
                }
                setPairingOpen(true);
                setMessage("Pairing opened below.");
              }}
            >
              Pair
            </NativeButton>
            <NativeButton
              accessibilityLabel="Not now"
              disabled={busy}
              onPress={() => {
                setPairingOpen(false);
                setMode("root");
              }}
            >
              Not now
            </NativeButton>
          </View>
          {pairingOpen && pairingPanel ? pairingPanel : null}
        </NativeSurface>
      ) : null}
      {mode === "root"
        ? groupSettingsRows(rows).map((group) => (
            <NativeSurface
              key={group.section}
              accessibilityLabel={group.section}
              style={styles.card}
            >
              {group.rows.map((row) => renderRow(row))}
            </NativeSurface>
          ))
        : null}
      {mode === "edit" ? (
        <NativeSurface
          accessibilityLabel="Connection editor and provider setup help"
          style={styles.card}
        >
          {draftNote ? <Text>{draftNote}</Text> : null}
          {kind.trim() && !canAnswerChats(kind) ? (
            <Text>
              A “{kind.trim()}” server cannot answer chats in this version.
              Provider types that can: lm-studio, ollama, omlx, jan, unsloth,
              llama.cpp, openai-compatible, openai, anthropic, gemini, mistral,
              openrouter, deepseek, zai, vercel-gateway.
            </Text>
          ) : null}
          <NativeInput
            accessibilityLabel="Connection name"
            label="Name"
            value={name}
            onChangeText={setName}
            editable={!busy}
          />
          <NativeInput
            accessibilityLabel="Provider type"
            label="Provider (e.g. lm-studio, ollama, openrouter)"
            value={kind}
            onChangeText={setKind}
            editable={!busy}
            autoCapitalize="none"
          />
          <NativeInput
            accessibilityLabel="Server host"
            label="Server URL or LAN host"
            value={host}
            onChangeText={setHost}
            editable={!busy}
            autoCapitalize="none"
            keyboardType="url"
            placeholder="http://192.168.1.20:1234"
          />
          {canAnswerChats(kind) ? (
            <>
              <NativeInput
                accessibilityLabel="API key"
                label="API key"
                value={apiKey}
                onChangeText={setApiKey}
                editable={!busy}
                autoCapitalize="none"
                secureTextEntry
              />
              <Text style={quiet}>{keyNote}</Text>
              {selected?.credentialRef ? (
                <NativeButton
                  tone="danger"
                  accessibilityLabel="Remove saved API key"
                  disabled={busy}
                  onPress={() => void removeKey(selected)}
                >
                  Remove saved API key
                </NativeButton>
              ) : null}
            </>
          ) : null}
          {cloudConnectionKind(kind) ? null : (
            <>
              <Text style={quiet}>
                Advanced: a custom header, for a server that needs one.
              </Text>
              <NativeInput
                accessibilityLabel="Custom header name"
                label="Custom header name"
                value={headerName}
                onChangeText={setHeaderName}
                editable={!busy}
                autoCapitalize="none"
              />
              <NativeInput
                accessibilityLabel="Custom header value"
                label="Custom header value"
                value={headerValue}
                onChangeText={setHeaderValue}
                editable={!busy}
                secureTextEntry
              />
              <View style={styles.row}>
                <Text style={styles.grow}>
                  Enable custom headers when connecting
                </Text>
                <Switch
                  accessibilityLabel="Enable custom headers"
                  value={headersEnabled}
                  onValueChange={setHeadersEnabled}
                  disabled={busy}
                />
              </View>
              <Text>
                {Platform.OS === "web"
                  ? "Header values stay in memory for this tab. Only opaque references are saved with this connection. Re-enter values after reloading. Discovery never reads or sends them."
                  : "Header values are written to secure storage and only their opaque references are saved with this connection. Discovery never reads or sends them."}
              </Text>
            </>
          )}
          {selected && selected.headerRefs.length > 0 ? (
            <NativeButton
              tone="danger"
              accessibilityLabel="Remove custom headers from selected connection"
              disabled={busy}
              onPress={() => void clearHeaders(selected)}
            >
              Remove saved custom headers
            </NativeButton>
          ) : null}
          <View style={styles.row}>
            <NativeButton
              accessibilityLabel="Save connection"
              disabled={busy || !name.trim() || !host.trim()}
              onPress={() => void save()}
            >
              {busy ? "Working…" : "Save connection"}
            </NativeButton>
            {selected ? (
              <NativeButton
                accessibilityLabel="Test selected connection"
                disabled={busy}
                onPress={() => void check(selected)}
              >
                Test
              </NativeButton>
            ) : null}
          </View>
          {nextStep ? (
            <View
              accessibilityRole="summary"
              style={[
                styles.nextStep,
                { backgroundColor: theme.colors.primaryContainer },
              ]}
            >
              <Text style={{ color: theme.colors.onPrimaryContainer }}>
                {nextStep.sentence}
              </Text>
              <NativeButton
                accessibilityLabel={`${nextStep.action} for ${selected?.name ?? "this server"}`}
                mode="contained"
                disabled={busy}
                onPress={() =>
                  selected && onChooseModel
                    ? onChooseModel(selected.id)
                    : onOpenRow?.("model-selection")
                }
              >
                {nextStep.action}
              </NativeButton>
            </View>
          ) : null}
          {canAnswerChats(kind) ? (
            <>
              <Text accessibilityRole="header" variant="titleMedium">
                {help.title}
              </Text>
              {help.steps.map((step) => (
                <Text key={step}>• {step}</Text>
              ))}
            </>
          ) : null}
        </NativeSurface>
      ) : null}
      {mode === "more" ? (
        <>
          <NativeSurface
            accessibilityLabel="Saved provider connections"
            style={styles.card}
          >
            <Text accessibilityRole="header" variant="titleLarge">
              Saved providers
            </Text>
            {items.length === 0 ? (
              <Text>No connections saved yet.</Text>
            ) : (
              items.map((item, index) => (
                <View key={item.id} style={styles.row}>
                  <View style={styles.grow}>
                    <Text variant="titleMedium">{item.name}</Text>
                    <Text>
                      {item.kind} · {item.host}
                    </Text>
                  </View>
                  <NativeButton
                    compact
                    accessibilityLabel={`Edit ${item.name}`}
                    disabled={busy}
                    onPress={() => {
                      edit(item);
                      setDraftNote("");
                      setMode("edit");
                    }}
                  >
                    Edit
                  </NativeButton>
                  <NativeButton
                    compact
                    accessibilityLabel={`Move ${item.name} up`}
                    disabled={busy || index === 0}
                    onPress={() => void move(item, -1)}
                  >
                    ↑
                  </NativeButton>
                  <NativeButton
                    compact
                    accessibilityLabel={`Move ${item.name} down`}
                    disabled={busy || index === items.length - 1}
                    onPress={() => void move(item, 1)}
                  >
                    ↓
                  </NativeButton>
                  <NativeButton
                    tone="danger"
                    compact
                    accessibilityLabel={`Delete ${item.name}`}
                    disabled={busy}
                    onPress={() => setDeleting(item)}
                  >
                    Delete
                  </NativeButton>
                </View>
              ))
            )}
          </NativeSurface>
          <NativeSurface
            accessibilityLabel="Local network server discovery"
            style={styles.card}
          >
            <Text accessibilityRole="header" variant="titleLarge">
              Find a server on your LAN
            </Text>
            <Text>
              Enter specific host names or IP addresses separated by commas or
              new lines. The scan asks for local network permission, checks at
              most 16 hosts with a short timeout, and sends no auth headers.
              Protected servers are shown as requiring authentication.
            </Text>
            {!discoveryAvailable ? (
              <Text>
                Native LAN discovery permission is unavailable in this browser.
                Add a known server URL above and use Test. On an iPhone, use
                your computer's LAN address instead of localhost.
              </Text>
            ) : null}
            <NativeInput
              accessibilityLabel="LAN hosts to check"
              label="LAN hosts to check"
              value={discoveryHosts}
              onChangeText={setDiscoveryHosts}
              autoCapitalize="none"
              placeholder="192.168.1.20:1234"
              multiline
            />
            <NativeButton
              accessibilityLabel="Request permission and scan entered LAN hosts"
              disabled={busy || !discoveryAvailable || !discoveryHosts.trim()}
              onPress={() => void discover()}
            >
              Request permission and scan
            </NativeButton>
            {results.map((result) => (
              <View key={`${result.host}:${result.status}`} style={styles.row}>
                <Text style={styles.grow}>
                  {result.host} —{" "}
                  {result.status === "found"
                    ? `${result.provider} server`
                    : result.status === "auth-required"
                      ? "server found; authentication required"
                      : "no compatible server found"}
                </Text>
                {result.status !== "not-found" ? (
                  <NativeButton
                    compact
                    accessibilityLabel={`Add server at ${result.host}`}
                    disabled={busy}
                    onPress={() => {
                      beginNew();
                      setHost(`http://${result.host}`);
                      setKind(result.provider ?? "openai-compatible");
                      setName(
                        result.provider === "lm-studio"
                          ? "LM Studio"
                          : "Discovered server",
                      );
                      setDraftNote("");
                      setMode("edit");
                    }}
                  >
                    Add
                  </NativeButton>
                ) : null}
              </View>
            ))}
          </NativeSurface>
        </>
      ) : null}
      {footer.map((row) => (
        <Text key={row.id} style={quiet}>
          {row.title}
        </Text>
      ))}
      {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
      <Portal>
        <Dialog
          visible={deleting !== null}
          dismissable={!busy}
          onDismiss={() => setDeleting(null)}
        >
          <Dialog.Title>{deleteCopy?.title ?? "Delete server?"}</Dialog.Title>
          <Dialog.Content>
            <Text>{deleteCopy?.body ?? ""}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <NativeButton
              accessibilityLabel="Cancel server deletion"
              disabled={busy}
              onPress={() => setDeleting(null)}
            >
              Cancel
            </NativeButton>
            <NativeButton
              tone="danger"
              accessibilityLabel="Confirm server deletion"
              textColor={theme.colors.error}
              disabled={busy || !deleting}
              onPress={() => {
                if (!deleting) return;
                const item = deleting;
                setDeleting(null);
                void remove(item);
              }}
            >
              Delete
            </NativeButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 16 },
  card: { padding: 16, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  grow: { flex: 1 },
  sectionLabel: { letterSpacing: 0.8 },
  check: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  navRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  dimmed: { opacity: 0.55 },
  nextStep: { padding: 12, borderRadius: 12, gap: 8 },
});
