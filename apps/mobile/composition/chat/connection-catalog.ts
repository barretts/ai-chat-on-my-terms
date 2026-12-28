import type { SQLiteDatabasePort } from "@locallab/storage/sqlite-core";
import {
  SQLiteConnectionStore,
  savedConnectionRegistration,
} from "../../features/connections/store";
import { SQLiteModelSelectionRepository } from "../../features/models/selection";
import { SQLiteChatProviderRegistry } from "./providers";

export { savedConnectionRegistration };

/**
 * What a chat can use, after every saved server that a chat adapter can
 * answer has been given its chat half (once per server).
 */
export async function openConnectionCatalog(db: SQLiteDatabasePort) {
  await new SQLiteConnectionStore(db).offerChatToSavedServers(
    (connectionId, scoped) =>
      new SQLiteModelSelectionRepository(scoped).modelForConnection(
        connectionId,
      ),
  );
  return new SQLiteChatProviderRegistry(db);
}
