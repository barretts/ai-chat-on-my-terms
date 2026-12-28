import {
  exportConversationPdf,
  exportConversationTxt,
  type ArchiveConversation,
} from "@locallab/chat/archives";

export const EXPORT_FORMATS = [
  { id: "pdf", label: "Export as PDF" },
  { id: "txt", label: "Export as TXT" },
  { id: "markdown", label: "Export as Markdown" },
  { id: "json", label: "Export as JSON" },
  { id: "obsidian", label: "Export for Obsidian" },
] as const;

export type ExportFormatId = (typeof EXPORT_FORMATS)[number]["id"];

export interface ExportChatMessage {
  id: string;
  role: string;
  text: string;
  modelId?: string;
}

export interface ExportChat {
  id: string;
  title: string;
  folder?: string;
  messages: readonly ExportChatMessage[];
}

export interface ExportedChatFile {
  format: ExportFormatId;
  filename: string;
  mediaType: string;
  bytes: Uint8Array;
}

function slug(title: string): string {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "chat";
}

function archiveOf(chat: ExportChat): ArchiveConversation {
  return {
    id: chat.id,
    title: chat.title,
    messages: chat.messages.map((message) => ({
      id: message.id,
      role: message.role,
      parts: [{ type: "text", text: message.text }],
    })),
  };
}

function markdownOf(chat: ExportChat): string {
  const blocks = [`# ${chat.title}`, ""];
  for (const message of chat.messages) {
    blocks.push(`**${message.role}**`, "", message.text, "");
  }
  return blocks.join("\n");
}

function obsidianOf(chat: ExportChat): string {
  const folder = chat.folder?.trim() || "Chats";
  const blocks = [
    "---",
    `title: ${chat.title}`,
    `folder: ${folder}`,
    "---",
    "",
    `# ${chat.title}`,
    "",
  ];
  for (const message of chat.messages) {
    blocks.push(`## ${message.role}`, "", message.text, "", "---", "");
  }
  return blocks.join("\n");
}

export function exportChat(
  chat: ExportChat,
  format: ExportFormatId,
): ExportedChatFile {
  const base = slug(chat.title);
  if (format === "pdf") {
    return {
      format,
      filename: `${base}.pdf`,
      mediaType: "application/pdf",
      bytes: exportConversationPdf(archiveOf(chat)),
    };
  }
  if (format === "txt") {
    return {
      format,
      filename: `${base}.txt`,
      mediaType: "text/plain",
      bytes: exportConversationTxt(archiveOf(chat)),
    };
  }
  if (format === "markdown") {
    return {
      format,
      filename: `${base}.md`,
      mediaType: "text/markdown",
      bytes: new TextEncoder().encode(markdownOf(chat)),
    };
  }
  if (format === "obsidian") {
    return {
      format,
      filename: `${base}.obsidian.md`,
      mediaType: "text/markdown",
      bytes: new TextEncoder().encode(obsidianOf(chat)),
    };
  }
  return {
    format,
    filename: `${base}.json`,
    mediaType: "application/json",
    bytes: new TextEncoder().encode(
      JSON.stringify({
        id: chat.id,
        title: chat.title,
        folder: chat.folder ?? "",
        messages: chat.messages,
      }),
    ),
  };
}

export function decodeExport(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}
