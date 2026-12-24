import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";

export type StorageKind = "chat" | "model" | "image" | "file" | "temporary";

/** Same fields the catalog's installed-model delete accepts. */
export interface StoredModel {
  catalogId: string;
  blobId: string;
  name: string;
  sizeBytes: number;
  sha256: string;
}

export interface StorageItem {
  id: string;
  kind: StorageKind;
  name: string;
  bytes: number;
  model?: StoredModel;
  chatId?: string;
  path?: string;
  blobId?: string;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024)
    return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

/** Chats, models, images, and files, biggest first. Temporary files stay off this list. */
export function listStorage(items: readonly StorageItem[]): StorageItem[] {
  return items
    .filter((item) => item.kind !== "temporary")
    .slice()
    .sort(
      (a, b) =>
        b.bytes - a.bytes ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    );
}

/** Removes temporary files only. Models and chats are not passed to remove. */
export async function cleanTemporaryStorage(
  items: readonly StorageItem[],
  remove: (item: StorageItem) => Promise<void>,
): Promise<StorageItem[]> {
  const targets = items.filter((item) => item.kind === "temporary");
  for (const item of targets) await remove(item);
  return targets;
}

/**
 * Model rows call the catalog delete the caller passes in.
 * Other selected rows use deleteOther.
 */
export async function deleteSelectedStorage(
  items: readonly StorageItem[],
  selectedIds: readonly string[],
  deleteModel: (model: StoredModel) => Promise<void>,
  deleteOther: (item: StorageItem) => Promise<void>,
): Promise<StorageItem[]> {
  const selected = new Set(selectedIds);
  const deleted: StorageItem[] = [];
  for (const item of items) {
    if (!selected.has(item.id) || item.kind === "temporary") continue;
    if (item.kind === "model") {
      if (!item.model)
        throw new Error("Model delete needs the catalog record.");
      await deleteModel(item.model);
    } else {
      await deleteOther(item);
    }
    deleted.push(item);
  }
  return deleted;
}

/**
 * Starter persona pictures ship with the app and are stored like picked
 * photos. They belong to their persona, so they are not offered for deletion.
 */
const NOT_BUILT_IN = ` AND NOT EXISTS (
  SELECT 1 FROM chat_attachments a
  WHERE json_extract(a.descriptor_json, '$.metadata.source') = 'bundled-avatar'
    AND (a.blob_ref = b.id OR json_extract(a.descriptor_json, '$.previewRef') = b.id)
)`;

async function tableExists(
  db: SQLiteDatabasePort,
  name: string,
): Promise<boolean> {
  const row = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    name,
  );
  return row !== null;
}

/** Device inventory. Partial model downloads are temporary, not installed models. */
export async function loadStorageInventory(
  db: SQLiteDatabasePort,
  input: { models?: readonly StoredModel[] } = {},
): Promise<StorageItem[]> {
  const items: StorageItem[] = [];
  if (await tableExists(db, "conversations")) {
    const chats = await db.getAllAsync<{
      id: string;
      name: string;
      bytes: number;
    }>(
      `SELECT c.id AS id,
              COALESCE(NULLIF(TRIM(c.title), ''), 'New chat') AS name,
              COALESCE((SELECT SUM(LENGTH(parts_json)) FROM messages m WHERE m.conversation_id = c.id), 0) AS bytes
       FROM conversations c`,
    );
    for (const chat of chats)
      items.push({
        id: `chat:${chat.id}`,
        kind: "chat",
        name: chat.name,
        bytes: Number(chat.bytes) || 0,
        chatId: chat.id,
      });
  }
  if (await tableExists(db, "chat_workspace_files")) {
    const files = await db.getAllAsync<{
      conversation_id: string;
      path: string;
      byte_length: number;
    }>("SELECT conversation_id, path, byte_length FROM chat_workspace_files");
    for (const file of files)
      items.push({
        id: `file:${file.conversation_id}:${file.path}`,
        kind: "file",
        name: file.path,
        bytes: Number(file.byte_length) || 0,
        chatId: file.conversation_id,
        path: file.path,
      });
  }
  if (await tableExists(db, "managed_blobs")) {
    const images = await db.getAllAsync<{
      id: string;
      byte_length: number;
      mime_type: string;
    }>(
      `SELECT id, byte_length, mime_type FROM managed_blobs b WHERE mime_type LIKE 'image/%'${
        (await tableExists(db, "chat_attachments")) ? NOT_BUILT_IN : ""
      }`,
    );
    for (const image of images)
      items.push({
        id: `image:${image.id}`,
        kind: "image",
        name: image.mime_type || "Image",
        bytes: Number(image.byte_length) || 0,
        blobId: image.id,
      });
  }
  for (const model of input.models ?? [])
    items.push({
      id: `model:${model.catalogId}`,
      kind: "model",
      name: model.name,
      bytes: model.sizeBytes,
      model,
    });
  if (await tableExists(db, "local_model_download_stages")) {
    const stages = await db.getAllAsync<{ blob_id: string }>(
      "SELECT blob_id FROM local_model_download_stages",
    );
    for (const stage of stages)
      items.push({
        id: `temporary:${stage.blob_id}`,
        kind: "temporary",
        name: "Partial model download",
        bytes: 0,
        blobId: stage.blob_id,
        path: `locallab/blobs/.model-partial-${stage.blob_id}`,
      });
  }
  return items;
}
