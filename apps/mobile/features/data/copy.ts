/** User-facing data-screen copy. No price, account, or cloud-backup pitch. */

/**
 * What Import Chats reads (features/data/transfer.ts): this app's own Export
 * All Chats ZIP, and LM Studio chats as markdown, JSON, or a ZIP of either.
 */
export const IMPORT_CHATS_INTRO =
  "Bring back a ZIP exported here, or import LM Studio chats (.md, .json or .zip).";

export const DATA_COPY = {
  aboutIntro:
    "Saved on this device and sent with every new chat, so you don't have to introduce yourself each time.",
  yourName: "Your name",
  aboutYou: "About you",
  save: "Save",
  clear: "Clear",
  storageIntro:
    "Space used by chats, models, images, and files. Biggest first.",
  cleanTemporary: "Clean temporary files",
  cleanTemporaryNote: "Removes temporary files. Models and chats stay.",
  deleteSelected: "Delete selected",
  confirmDelete: "Delete the selected items?",
  cancel: "Cancel",
  exportIntro: "Download all conversations as a ZIP file.",
  exportAll: "Export all chats",
  importIntro: IMPORT_CHATS_INTRO,
  importChats: "Import chats",
  analyticsIntro:
    "Speed, first-token time, and how many messages each model answered.",
  analyticsSaved: "Saved on this device.",
  analyticsEmpty: "No usage yet. Stats stay on this device.",
  back: "Back to settings",
} as const;

export type DataSection =
  | "about-you"
  | "storage"
  | "export"
  | "import"
  | "analytics";

export function readDataSection(
  value: string | string[] | undefined,
): DataSection | "all" {
  const name = Array.isArray(value) ? value[0] : value;
  if (
    name === "about-you" ||
    name === "storage" ||
    name === "export" ||
    name === "import" ||
    name === "analytics"
  )
    return name;
  return "all";
}
