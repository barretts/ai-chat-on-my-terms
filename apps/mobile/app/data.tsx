import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import { Link, useLocalSearchParams } from "expo-router";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import { deleteConversation } from "../composition/chat/conversation-lifecycle";
import { describeError } from "../features/diagnostics/errors";
import {
  analyticsChart,
  clearAboutYou,
  loadAboutYou,
  loadStorageInventory,
  readChats,
  readDataSection,
  saveAboutYou,
  type AboutYou,
  type AnalyticsChart,
  type StorageItem,
  type StoredModel,
} from "../features/data";
import {
  pickChatImport,
  removeTemporaryPath,
  shareZip,
} from "../features/data/device-files";
import { DataScreen } from "../features/data/screen";
import {
  exportAllChatsZip,
  importChatsIntoDatabase,
} from "../features/data/transfer";
import { createId } from "../platform/crypto";
import { openMobileDatabase } from "../platform/database-open";
import {
  listInstalledModels,
  type InstalledLocalModel,
} from "../platform/model-download";
import { useAnnouncedState } from "../features/feedback/notice";

const EMPTY_CHART: AnalyticsChart = {
  messages: 0,
  messageLabel: "0 messages",
  firstTokenMs: 0,
  firstTokenLabel: "0 ms first token",
  bars: [],
  savedLabel: "Saved on this device.",
};

function storedModel(model: InstalledLocalModel): StoredModel {
  return {
    catalogId: model.catalogId,
    blobId: model.blobId,
    name: model.name,
    sizeBytes: model.sizeBytes,
    sha256: model.sha256,
  };
}

function importStatus(created: number, badFiles: readonly string[]): string {
  const imported =
    created === 1 ? "Imported 1 chat." : `Imported ${created} chats.`;
  if (!badFiles.length) return imported;
  const named = badFiles.join(", ");
  const bad = `Could not read ${named}.`;
  return created ? `${imported} ${bad}` : bad;
}

export default function DataRoute() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ section?: string | string[] }>();
  const section = readDataSection(params.section);
  const [ready, setReady] = useState(false);
  const [about, setAbout] = useState<AboutYou>({ name: "", blurb: "" });
  const [items, setItems] = useState<StorageItem[]>([]);
  const [chart, setChart] = useState<AnalyticsChart>(EMPTY_CHART);
  const [status, setStatus] = useAnnouncedState("");
  const [error, setError] = useAnnouncedState("", "error");
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const db = await openMobileDatabase();
    let models: StoredModel[] = [];
    try {
      models = (await listInstalledModels()).map(storedModel);
    } catch {
      models = [];
    }
    setItems(await loadStorageInventory(db, { models }));
    setChart(await analyticsChart(db));
    setReady(true);
  }, []);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const db = await openMobileDatabase();
        const profile = await loadAboutYou(db);
        if (mounted) setAbout(profile);
        await reload();
      } catch (cause: unknown) {
        if (!mounted) return;
        setError(
          describeError(cause, {
            operation: "Open data",
            recovery: "Go back and open Data again.",
          }),
        );
      }
    })();
    return () => {
      mounted = false;
    };
  }, [reload]);

  const fail = (cause: unknown, operation: string, recovery: string) => {
    setError(describeError(cause, { operation, recovery }));
  };

  const withDb = async (
    operation: string,
    recovery: string,
    work: (db: SQLiteDatabasePort) => Promise<void>,
  ) => {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await work(await openMobileDatabase());
      await reload();
    } catch (cause) {
      fail(cause, operation, recovery);
    } finally {
      setBusy(false);
    }
  };

  if (!ready && !error)
    return (
      <View style={{ padding: 24 }}>
        <ActivityIndicator accessibilityLabel="Loading data" />
      </View>
    );

  return (
    <View style={{ flex: 1 }}>
      <Link href="/chat?panel=connections" style={{ padding: 16 }}>
        <Text style={{ color: theme.colors.primary, fontWeight: "600" }}>
          Back to settings
        </Text>
      </Link>
      <DataScreen
        section={section}
        about={about}
        busy={busy}
        status={status}
        error={error}
        chart={chart}
        items={items}
        onAbout={setAbout}
        onError={(cause) =>
          fail(cause, "Update storage", "Try that storage action again.")
        }
        onSaveAbout={() =>
          void withDb("Save about you", "Try Save again.", async (db) => {
            const saved = await saveAboutYou(db, about);
            setAbout(saved);
            setStatus("Saved on this device.");
          })
        }
        onClearAbout={() =>
          void withDb("Clear about you", "Try Clear again.", async (db) => {
            setAbout(await clearAboutYou(db));
            setStatus("Cleared. The next chat will not include it.");
          })
        }
        onChanged={async () => {
          await reload();
        }}
        onRemoveTemporary={async (item) => {
          const db = await openMobileDatabase();
          if (item.kind !== "temporary") return;
          if (item.blobId)
            await db.runAsync(
              "DELETE FROM local_model_download_stages WHERE blob_id = ?",
              item.blobId,
            );
          if (item.path) {
            try {
              await removeTemporaryPath(item.path);
            } catch {
              // The stage row is gone even when the partial file was already removed.
            }
          }
        }}
        onDeleteOther={async (item) => {
          const db = await openMobileDatabase();
          if (item.kind === "chat" && item.chatId) {
            await deleteConversation(db, item.chatId);
            return;
          }
          if (item.kind === "file" && item.chatId && item.path) {
            await db.runAsync(
              "DELETE FROM chat_workspace_files WHERE conversation_id = ? AND path = ?",
              item.chatId,
              item.path,
            );
            return;
          }
          if (item.kind === "image" && item.blobId) {
            const tables = await db.getAllAsync<{ name: string }>(
              "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('blob_references', 'managed_blobs')",
            );
            const names = new Set(tables.map((table) => table.name));
            if (names.has("blob_references"))
              await db.runAsync(
                "DELETE FROM blob_references WHERE blob_id = ?",
                item.blobId,
              );
            if (names.has("managed_blobs"))
              await db.runAsync(
                "DELETE FROM managed_blobs WHERE id = ?",
                item.blobId,
              );
          }
        }}
        onExport={() =>
          void withDb(
            "Export all chats",
            "Try Export all chats again.",
            async (db) => {
              const bytes = exportAllChatsZip(await readChats(db));
              await shareZip("chats.zip", bytes);
              setStatus("ZIP ready.");
            },
          )
        }
        onImport={() =>
          void withDb(
            "Import chats",
            "Choose an LM Studio markdown file or zip and try Import again.",
            async (db) => {
              const picked = await pickChatImport();
              if (!picked) {
                setStatus("Import canceled.");
                return;
              }
              const report = await importChatsIntoDatabase(
                db,
                picked,
                createId,
              );
              setStatus(
                importStatus(report.createdIds.length, report.badFiles),
              );
            },
          )
        }
      />
    </View>
  );
}
