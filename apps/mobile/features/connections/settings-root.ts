import {
  IDLE_TTL_VALUE,
  defaultAdvancedKnobs,
  embeddingModelLabel,
  type AdvancedKnobs,
} from "./remote-knobs";
import {
  ON_DEVICE_ENGINE_LABEL,
  ON_DEVICE_TARGET,
  newMessageTargetLabel,
  type ServerStatus,
} from "./servers";

export const ADVANCED_DEFAULT = false;

export const PRODUCT_NAME = "AI Chat on My Terms";
export const PRODUCT_VERSION = "Version 0.1.1 (Build 39)";
export const PRODUCT_DESCRIPTION =
  "My phone, my PC, my cloud — I refuse to pick one AI.";

export const PRIVACY_URL = "https://aichat.sosuke.com/privacy/";
export const DOCUMENTATION_URL = "https://aichat.sosuke.com/support/";
export const SUPPORT_EMAIL = "mailto:barrett@sosuke.com";

export interface SettingsRow {
  id: string;
  section: string;
  role:
    | "header"
    | "status"
    | "button"
    | "check"
    | "switch"
    | "link"
    | "value"
    | "footer";
  title: string;
  subtitle?: string;
  href?: string;
  checked?: boolean;
  editable?: boolean;
  switchOn?: boolean;
  switchDisabled?: boolean;
  value?: string;
}

export interface SettingsModelInput {
  advanced: boolean;
  status: ServerStatus;
  connections: readonly { id: string; name: string; host: string }[];
  checkedTarget: string;
  knobs: AdvancedKnobs;
  modelSelectionLabel?: string;
  personaName?: string;
  imageGeneration?: string;
}

export function dataScreenTarget(
  id: string,
): "analytics" | "about-you" | "storage" | "export" | "import" | null {
  switch (id) {
    case "analytics":
      return "analytics";
    case "about-you":
      return "about-you";
    case "storage":
      return "storage";
    case "export-chats":
      return "export";
    case "import-chats":
      return "import";
    default:
      return null;
  }
}

export function dataScreenHref(id: string): string | null {
  const section = dataScreenTarget(id);
  return section ? `/data?section=${section}` : null;
}

export function platformScreenHref(
  id: string,
): "/widgets" | "/watch" | null {
  switch (id) {
    case "widgets":
      return "/widgets";
    case "apple-watch":
      return "/watch";
    default:
      return null;
  }
}

function dataButton(
  id: "analytics" | "about-you" | "storage" | "export-chats" | "import-chats",
  title: string,
  subtitle: string,
): SettingsRow {
  const href = dataScreenHref(id);
  return {
    id,
    section: "data",
    role: "button",
    title,
    subtitle,
    ...(href ? { href } : {}),
  };
}

export function closedLinkMessage(id: string): string {
  switch (id) {
    case "terms":
      return "Terms are not published as a separate page yet.";
    case "changelog":
      return "Version history is the version at the bottom of Settings.";
    case "rate":
      return "App Store review opens when this build has a store listing.";
    default:
      return "";
  }
}

export function settingsRows(input: SettingsModelInput): SettingsRow[] {
  const rows: SettingsRow[] = [];
  const push = (row: SettingsRow, advancedOnly = false) => {
    if (advancedOnly && !input.advanced) return;
    rows.push(row);
  };
  const header = (section: string, title: string, advancedOnly = false) =>
    push(
      { id: `${section}-header`, section, role: "header", title },
      advancedOnly,
    );

  push({
    id: "guest",
    section: "header",
    role: "value",
    title: "Guest",
    subtitle: "Not signed in",
  });

  header("server", "SERVER");
  push({
    id: "server-status",
    section: "server",
    role: "status",
    title: input.status,
    subtitle: newMessageTargetLabel(input.connections, input.checkedTarget),
  });
  push({
    id: "test-servers",
    section: "server",
    role: "button",
    title: "Test servers",
  });
  push({
    id: "on-device",
    section: "server",
    role: "check",
    title: "Run AI on this device",
    subtitle: ON_DEVICE_ENGINE_LABEL,
    checked: input.checkedTarget === ON_DEVICE_TARGET,
    editable: true,
  });
  for (const connection of input.connections)
    push({
      id: `server:${connection.id}`,
      section: "server",
      role: "check",
      title: connection.name,
      subtitle: connection.host,
      checked: input.checkedTarget === connection.id,
      editable: true,
    });
  push({
    id: "more-servers",
    section: "server",
    role: "button",
    title: "More servers",
    subtitle: "Add, rename, or manage all servers.",
  });
  push({
    id: "add-server",
    section: "server",
    role: "button",
    title: "+ Add Server",
  });

  header("remote", "REMOTE ACCESS");
  push({
    id: "remote-access",
    section: "remote",
    role: "button",
    title: "Remote Access",
    subtitle: "LM Studio from anywhere.",
  });

  header("models", "MODELS");
  push({
    id: "model-selection",
    section: "models",
    role: "button",
    title: "Model Selection",
    subtitle: input.modelSelectionLabel ?? "Choose a model",
  });
  push({
    id: "model-parameters",
    section: "models",
    role: "button",
    title: "Model Parameters",
    subtitle: "Temperature, tokens, penalties.",
  });
  push({
    id: "personas",
    section: "models",
    role: "button",
    title: "Personas and System Prompts",
    subtitle: input.personaName?.trim() || "Choose a persona",
  });

  push({
    id: "appearance",
    section: "appearance",
    role: "button",
    title: "Appearance",
    subtitle: "Theme, backgrounds, avatars.",
  });
  push({
    id: "image-generation",
    section: "appearance",
    role: "value",
    title: "Image Generation",
    value: input.imageGeneration ?? "Disabled",
  });
  push({
    id: "voice",
    section: "appearance",
    role: "button",
    title: "Voice Settings",
    subtitle: "Text-to-speech, voice input, and voice mode.",
  });
  push({
    id: "transcription",
    section: "appearance",
    role: "button",
    title: "Transcription",
    subtitle: "Whisper downloads and transcribed files.",
  });

  header("platform", "PLATFORM");
  const widgetsHref = platformScreenHref("widgets");
  push({
    id: "widgets",
    section: "platform",
    role: "button",
    title: "Widget Settings",
    subtitle: "Configure home screen widgets.",
    ...(widgetsHref ? { href: widgetsHref } : {}),
  });
  const watchHref = platformScreenHref("apple-watch");
  push({
    id: "apple-watch",
    section: "platform",
    role: "button",
    title: "Apple Watch",
    subtitle:
      "Personas on the watch home screen, and whether assistant replies use a bubble.",
    ...(watchHref ? { href: watchHref } : {}),
  });
  push({
    id: "siri",
    section: "platform",
    role: "button",
    title: "Siri & Shortcuts",
    subtitle:
      "Voice search, voice chat, sample Shortcuts, and the locallab:// URL scheme.",
  });
  push({
    id: "language",
    section: "platform",
    role: "value",
    title: "Language",
    value: "System Default",
  });

  header("data", "DATA");
  push(
    dataButton(
      "analytics",
      "Analytics",
      "Usage stats, tokens & model insights.",
    ),
  );
  push(
    dataButton(
      "about-you",
      "About you",
      "Your name and what the AI should know about you.",
    ),
  );
  push({
    id: "memories",
    section: "data",
    role: "button",
    title: "Memories",
    subtitle: "Remembers you across chats.",
  });
  push({
    id: "app-lock",
    section: "data",
    role: "button",
    title: "App Lock",
    subtitle: "Require Face ID or PIN after the app is closed.",
  });
  push(
    dataButton("storage", "Storage", "See what takes up space and clean it up."),
  );
  push(
    dataButton(
      "export-chats",
      "Export All Chats",
      "Download all conversations as a ZIP file.",
    ),
  );
  push(
    dataButton(
      "import-chats",
      "Import Chats",
      "Import LM Studio chat exports (.md or .zip).",
    ),
  );

  header("advanced", "ADVANCED FEATURES", true);
  push(
    {
      id: "runtime-info",
      section: "advanced",
      role: "switch",
      title: "Show Runtime Info",
      subtitle: "Display model architecture and runtime.",
      switchOn: input.knobs.showRuntimeInfo,
    },
    true,
  );
  push(
    {
      id: "arena-share",
      section: "advanced",
      role: "switch",
      title: "Share Arena speed results",
      subtitle: "Anonymous device + model + speed only. No prompts or answers.",
      switchOn: input.knobs.shareArenaResults,
      switchDisabled: false,
    },
    true,
  );
  push(
    {
      id: "live-activity",
      section: "advanced",
      role: "switch",
      title: "Live Activity",
      subtitle:
        "Process your A.I. request even when you exit the app or lock it.",
      switchOn: input.knobs.liveActivity,
    },
    true,
  );
  push(
    {
      id: "embedding-model",
      section: "advanced",
      role: "value",
      title: "Embedding Model",
      value: embeddingModelLabel(input.knobs),
    },
    true,
  );
  push(
    {
      id: "semantic-search",
      section: "advanced",
      role: "switch",
      title: "Enable Semantic Search",
      subtitle: "Find relevant messages using embeddings.",
      switchOn:
        Boolean(input.knobs.embeddingModelId) && input.knobs.semanticSearch,
      switchDisabled: !input.knobs.embeddingModelId,
    },
    true,
  );
  push(
    {
      id: "idle-ttl",
      section: "advanced",
      role: "value",
      title: "Idle TTL",
      value: IDLE_TTL_VALUE,
    },
    true,
  );
  push(
    {
      id: "tool-calling",
      section: "advanced",
      role: "button",
      title: "Tool Calling",
      subtitle: "Web search, MCP servers, and limits.",
    },
    true,
  );

  header("legal", "LEGAL");
  push({
    id: "documentation",
    section: "legal",
    role: "link",
    title: "Documentation",
    subtitle:
      "Setup guides for Group Chat, ComfyUI, keyboard behavior, and more.",
    href: DOCUMENTATION_URL,
  });
  push({
    id: "privacy",
    section: "legal",
    role: "link",
    title: "Privacy Policy",
    subtitle: "Chats stay on your devices.",
    href: PRIVACY_URL,
  });
  push({
    id: "terms",
    section: "legal",
    role: "link",
    title: "Terms of Service",
    subtitle: "Terms and conditions.",
  });
  push({
    id: "changelog",
    section: "legal",
    role: "link",
    title: "Changelog",
    subtitle: "Version history & updates.",
  });
  push({
    id: "rate",
    section: "legal",
    role: "link",
    title: "Rate",
    subtitle: "Love the app? Leave a review on the App Store.",
  });

  header("support", "SUPPORT");
  push({
    id: "support",
    section: "support",
    role: "link",
    title: "Support",
    subtitle:
      "Email a question or a feature idea. Nothing is posted on a public board.",
    href: SUPPORT_EMAIL,
  });

  push({
    id: "footer-name",
    section: "footer",
    role: "footer",
    title: PRODUCT_NAME,
  });
  push({
    id: "footer-version",
    section: "footer",
    role: "footer",
    title: PRODUCT_VERSION,
  });
  push({
    id: "footer-description",
    section: "footer",
    role: "footer",
    title: PRODUCT_DESCRIPTION,
  });
  return rows;
}

export function settingsSectionHeaders(advanced: boolean): string[] {
  return settingsRows({
    advanced,
    status: "Ready",
    connections: [],
    checkedTarget: ON_DEVICE_TARGET,
    knobs: defaultAdvancedKnobs(),
  })
    .filter((row) => row.role === "header")
    .map((row) => row.title);
}

export function groupSettingsRows(
  rows: readonly SettingsRow[],
): { section: string; rows: SettingsRow[] }[] {
  const groups: { section: string; rows: SettingsRow[] }[] = [];
  for (const row of rows) {
    if (row.section === "header" || row.section === "footer") continue;
    const last = groups[groups.length - 1];
    if (!last || last.section !== row.section)
      groups.push({ section: row.section, rows: [row] });
    else last.rows.push(row);
  }
  return groups;
}
