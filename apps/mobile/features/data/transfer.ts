import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  importLMStudioExport,
  type ArchiveConversation,
} from "@locallab/chat/archives";
import type { SQLiteDatabasePort } from "@locallab/storage/sqlite-core";

export interface ExportChatMessage {
  id: string;
  role: string;
  text: string;
}

export interface ExportChat {
  id: string;
  title: string;
  messages: ExportChatMessage[];
}

export interface ImportedMessage {
  role: "system" | "developer" | "user" | "assistant" | "tool";
  text: string;
}

export interface ImportedChat {
  title: string;
  messages: ImportedMessage[];
  source: string;
}

export interface ImportReport {
  titles: string[];
  createdIds: string[];
  badFiles: string[];
}

const ID_PATH = /^[A-Za-z0-9._-]{1,80}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOfParts(partsJson: string): string {
  try {
    const parts = JSON.parse(partsJson) as unknown;
    if (!Array.isArray(parts)) return "";
    return parts
      .map((part) =>
        isRecord(part) && typeof part.text === "string" ? part.text : "",
      )
      .filter(Boolean)
      .join("\n");
  } catch {
    return "";
  }
}

export async function readChats(db: SQLiteDatabasePort): Promise<ExportChat[]> {
  const conversations = await db.getAllAsync<{
    id: string;
    title: string | null;
  }>("SELECT id, title FROM conversations ORDER BY created_at, id");
  const chats: ExportChat[] = [];
  for (const conversation of conversations) {
    const messages = await db.getAllAsync<{
      id: string;
      role: string;
      parts_json: string;
    }>(
      "SELECT id, role, parts_json FROM messages WHERE conversation_id = ? ORDER BY sequence, id",
      conversation.id,
    );
    chats.push({
      id: conversation.id,
      title: conversation.title?.trim() || "New chat",
      messages: messages.map((message) => ({
        id: message.id,
        role: message.role,
        text: textOfParts(message.parts_json),
      })),
    });
  }
  return chats;
}

function markdownOf(chat: ExportChat): string {
  const lines = [`# ${chat.title}`, ""];
  for (const message of chat.messages)
    lines.push(`**${message.role}**`, "", message.text, "");
  return lines.join("\n");
}

function exportPath(id: string): string {
  if (!ID_PATH.test(id))
    throw new Error("Chat id cannot be written into a ZIP.");
  return `chats/${id}`;
}

/** Markdown is the readable copy. JSON is what a reader of this ZIP restores. */
export function exportAllChatsZip(chats: readonly ExportChat[]): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const chat of chats) {
    const base = exportPath(chat.id);
    const json = { id: chat.id, title: chat.title, messages: chat.messages };
    entries[`${base}.json`] = strToU8(JSON.stringify(json));
    entries[`${base}.md`] = strToU8(markdownOf(chat));
  }
  entries["manifest.json"] = strToU8(
    JSON.stringify({ schema: "locallab-chat-export", version: 1, chats }),
  );
  return zipSync(entries);
}

export function readExportZip(bytes: Uint8Array): ExportChat[] {
  const files = unzipSync(bytes);
  const manifestBytes = files["manifest.json"];
  if (!manifestBytes) throw new Error("Export ZIP is missing manifest.json");
  const manifest = JSON.parse(strFromU8(manifestBytes)) as {
    chats?: ExportChat[];
  };
  if (!Array.isArray(manifest.chats))
    throw new Error("Export ZIP manifest has no chats");
  for (const chat of manifest.chats) {
    const base = exportPath(chat.id);
    const markdown = files[`${base}.md`];
    const jsonBytes = files[`${base}.json`];
    if (!markdown || !jsonBytes)
      throw new Error(`Export ZIP is missing readable files for ${chat.id}`);
    const json = JSON.parse(strFromU8(jsonBytes)) as ExportChat;
    if (json.title !== chat.title || json.id !== chat.id)
      throw new Error("Export JSON does not match the manifest");
    if (!strFromU8(markdown).includes(chat.title))
      throw new Error("Export markdown is not readable");
  }
  return manifest.chats;
}

function normalizeRole(role: string): ImportedMessage["role"] | null {
  const value = role.toLowerCase();
  if (
    value === "user" ||
    value === "system" ||
    value === "developer" ||
    value === "assistant" ||
    value === "tool"
  )
    return value;
  if (value === "model" || value === "ai") return "assistant";
  return null;
}

export function parseLmStudioMarkdown(
  filename: string,
  text: string,
): ImportedChat | null {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  let title = "";
  const messages: ImportedMessage[] = [];
  let role: ImportedMessage["role"] | null = null;
  let body: string[] = [];
  const flush = () => {
    if (!role) return;
    const message = body.join("\n").trim();
    body = [];
    if (message) messages.push({ role, text: message });
    role = null;
  };
  for (const line of lines) {
    const trimmed = line.trim();
    const roleMatch =
      /^(?:#{2,3}\s+|\*\*)(user|assistant|system|model|ai)(?:\*\*)?:?\s*(.*)$/i.exec(
        trimmed,
      );
    if (roleMatch) {
      const next = normalizeRole(roleMatch[1] ?? "");
      if (next) {
        flush();
        role = next;
        if (roleMatch[2]) body.push(roleMatch[2]);
        continue;
      }
    }
    const heading = /^#\s+(.+?)\s*$/.exec(trimmed);
    if (heading && !title && !role) {
      title = heading[1]?.trim() ?? "";
      continue;
    }
    if (role) body.push(line);
  }
  flush();
  if (!messages.length) return null;
  const fallback = filename
    .replace(/^.*[/\\]/, "")
    .replace(/\.markdown$/i, "")
    .replace(/\.md$/i, "")
    .trim();
  return {
    title: title || fallback || "Imported chat",
    messages,
    source: filename,
  };
}

function chatsFromArchive(
  conversation: ArchiveConversation,
  source: string,
): ImportedChat {
  const messages: ImportedMessage[] = [];
  for (const message of conversation.messages) {
    const role = normalizeRole(message.role);
    if (!role) continue;
    const text = message.parts
      .map((part) =>
        isRecord(part) && typeof part.text === "string" ? part.text : "",
      )
      .filter(Boolean)
      .join("\n")
      .trim();
    if (text) messages.push({ role, text });
  }
  return {
    title: conversation.title?.trim() || "Imported chat",
    messages,
    source,
  };
}

function chatsFromJson(value: unknown, source: string): ImportedChat[] | null {
  if (!isRecord(value)) return null;
  if (
    Array.isArray(value.conversations) ||
    "version" in value ||
    "schemaVersion" in value
  ) {
    try {
      const chats = importLMStudioExport(value)
        .map((conversation) => chatsFromArchive(conversation, source))
        .filter((chat) => chat.messages.length > 0);
      return chats.length ? chats : null;
    } catch {
      return null;
    }
  }
  if (typeof value.title === "string" && Array.isArray(value.messages)) {
    const messages: ImportedMessage[] = [];
    for (const message of value.messages) {
      if (!isRecord(message) || typeof message.role !== "string") continue;
      const role = normalizeRole(message.role);
      const text = typeof message.text === "string" ? message.text.trim() : "";
      if (role && text) messages.push({ role, text });
    }
    if (!messages.length) return null;
    return [{ title: value.title.trim() || "Imported chat", messages, source }];
  }
  return null;
}

function decodeText(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function chatsFromNamedFile(
  name: string,
  bytes: Uint8Array,
): ImportedChat[] | null {
  const text = decodeText(bytes);
  if (text === null) return null;
  const lower = name.toLowerCase();
  if (lower.endsWith(".json")) {
    try {
      return chatsFromJson(JSON.parse(text), name);
    } catch {
      return null;
    }
  }
  if (
    lower.endsWith(".md") ||
    lower.endsWith(".markdown") ||
    lower.endsWith(".txt")
  ) {
    const chat = parseLmStudioMarkdown(name, text);
    return chat ? [chat] : null;
  }
  return null;
}

function chatsFromExportManifest(
  entries: Record<string, Uint8Array>,
): ImportedChat[] | null {
  const manifestBytes = entries["manifest.json"];
  if (!manifestBytes) return null;
  const text = decodeText(manifestBytes);
  if (text === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (
    !isRecord(value) ||
    value.schema !== "locallab-chat-export" ||
    !Array.isArray(value.chats)
  )
    return null;
  const chats: ImportedChat[] = [];
  for (const chat of value.chats) {
    if (
      !isRecord(chat) ||
      typeof chat.title !== "string" ||
      !Array.isArray(chat.messages)
    )
      return null;
    const messages: ImportedMessage[] = [];
    for (const message of chat.messages) {
      if (!isRecord(message) || typeof message.role !== "string") return null;
      const role = normalizeRole(message.role);
      const body = typeof message.text === "string" ? message.text.trim() : "";
      if (role && body) messages.push({ role, text: body });
    }
    chats.push({
      title: chat.title.trim() || "Imported chat",
      messages,
      source: "manifest.json",
    });
  }
  return chats;
}

function isZip(name: string, bytes: Uint8Array): boolean {
  if (name.toLowerCase().endsWith(".zip")) return true;
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  );
}

function fileName(path: string): string {
  const normalized = path.replaceAll("\\", "/");
  const parts = normalized.split("/");
  return parts[parts.length - 1] || normalized;
}

function skippedZipEntry(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  if (!normalized || normalized.endsWith("/")) return true;
  if (normalized.split("/").includes("__MACOSX")) return true;
  const name = fileName(normalized);
  return !name || name.startsWith(".");
}

/** Reads one markdown file or a zip. One bad entry is named; the other chats still import. */
export function readChatImport(file: { name: string; bytes: Uint8Array }): {
  chats: ImportedChat[];
  badFiles: string[];
} {
  if (isZip(file.name, file.bytes)) {
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(file.bytes);
    } catch {
      return { chats: [], badFiles: [file.name] };
    }
    const exported = chatsFromExportManifest(entries);
    if (exported) return { chats: exported, badFiles: [] };
    const chats: ImportedChat[] = [];
    const badFiles: string[] = [];
    for (const [path, bytes] of Object.entries(entries)) {
      if (skippedZipEntry(path)) continue;
      const name = fileName(path);
      const parsed = chatsFromNamedFile(name, bytes);
      if (!parsed) badFiles.push(name);
      else chats.push(...parsed);
    }
    return { chats, badFiles };
  }
  const parsed = chatsFromNamedFile(file.name, file.bytes);
  if (!parsed) return { chats: [], badFiles: [file.name] };
  return { chats: parsed, badFiles: [] };
}

export async function importChatsIntoDatabase(
  db: SQLiteDatabasePort,
  file: { name: string; bytes: Uint8Array },
  createId: () => string,
): Promise<ImportReport> {
  const read = readChatImport(file);
  const createdIds: string[] = [];
  const titles: string[] = [];
  for (const chat of read.chats) {
    const id = createId();
    const now = new Date().toISOString();
    await db.withTransactionAsync(async (transaction) => {
      const tx = transaction ?? db;
      await tx.runAsync(
        "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
        id,
        chat.title,
        now,
        now,
      );
      let sequence = 0;
      for (const message of chat.messages) {
        await tx.runAsync(
          "INSERT INTO messages (id, conversation_id, role, parts_json, sequence, created_at) VALUES (?, ?, ?, ?, ?, ?)",
          createId(),
          id,
          message.role,
          JSON.stringify([{ type: "text", text: message.text }]),
          sequence,
          now,
        );
        sequence += 1;
      }
    });
    createdIds.push(id);
    titles.push(chat.title);
  }
  return { titles, createdIds, badFiles: read.badFiles };
}
