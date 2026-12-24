import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import type { SecretRef } from "@locallab/security-secrets";
import {
  SQLiteConnectionRepository,
  chatConnectionKind,
  chatEndpoint,
  type SavedConnection,
} from "../../features/connections";
import { SQLiteModelSelectionRepository } from "../../features/models/selection";
import {
  SQLiteChatProviderRegistry,
  type ChatProviderRegistration,
} from "./providers";

/**
 * The chat registration for a server saved in Settings, or undefined when its
 * kind has no chat adapter or its address is not one that adapter accepts.
 * Unencrypted HTTP is never allowed here; Models grants it for local servers.
 */
export function savedConnectionRegistration(
  connection: SavedConnection,
  modelId: string,
): ChatProviderRegistration | undefined {
  const kind = chatConnectionKind(connection.kind);
  if (!kind) return undefined;
  let endpoint: string;
  try {
    endpoint = chatEndpoint(connection.kind, connection.host);
  } catch {
    return undefined;
  }
  return {
    id: connection.id,
    label: connection.name,
    kind,
    endpoint,
    modelId,
    ...(connection.credentialRef
      ? { credentialRef: connection.credentialRef as SecretRef }
      : {}),
    ...(connection.customHeadersEnabled && connection.headerRefs.length
      ? { headerRefs: connection.headerRefs as SecretRef[] }
      : {}),
    cleartextAuthorized: false,
    allowCrossProviderRouting: false,
  };
}

/** Adopt older server settings once; chat and Models then share one catalog. */
export async function openConnectionCatalog(db: SQLiteDatabasePort) {
  const registry = new SQLiteChatProviderRegistry(db);
  await registry.initialize();
  await db.execAsync(`CREATE TABLE IF NOT EXISTS connection_catalog_imports_local (
    connection_id TEXT PRIMARY KEY NOT NULL, imported_at TEXT NOT NULL
  )`);
  const legacy = await new SQLiteConnectionRepository(db).list();
  const selections = new SQLiteModelSelectionRepository(db);
  await selections.initialize();
  for (const connection of legacy) {
    if (!savedConnectionRegistration(connection, "model-discovery")) continue;
    if (
      await db.getFirstAsync(
        "SELECT connection_id FROM connection_catalog_imports_local WHERE connection_id=?",
        connection.id,
      )
    )
      continue;
    await db.withTransactionAsync(async (transaction) => {
      const scoped = transaction ?? db;
      const catalog = new SQLiteChatProviderRegistry(scoped);
      if (!(await catalog.get(connection.id))) {
        const modelId = await new SQLiteModelSelectionRepository(
          scoped,
        ).modelForConnection(connection.id);
        await catalog.save(
          savedConnectionRegistration(
            connection,
            modelId ?? "model-discovery",
          )!,
        );
      }
      await scoped.runAsync(
        "INSERT INTO connection_catalog_imports_local(connection_id,imported_at) VALUES(?,?) ON CONFLICT(connection_id) DO NOTHING",
        connection.id,
        new Date().toISOString(),
      );
    });
  }
  return registry;
}
