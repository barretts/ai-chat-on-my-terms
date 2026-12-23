import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";
import {
  DEFAULT_PARAMETERS,
  IMAGE_BACKENDS,
  TEMPLATE_IDS,
  defaultImageForm,
  type GenerationParameters,
  type ImageBackend,
  type ImageForm,
  type TemplateId,
} from "./image-generation";

/**
 * The image settings a person typed or chose. Test results, messages,
 * downloads in progress and review drafts belong to one visit and are not
 * kept.
 */
export type SavedImageForm = Pick<
  ImageForm,
  | "backend"
  | "url"
  | "promptStyle"
  | "templates"
  | "parameters"
  | "workflowName"
>;

export function savedImageForm(form: ImageForm): SavedImageForm {
  return {
    backend: form.backend,
    url: form.url,
    promptStyle: form.promptStyle,
    templates: { ...form.templates },
    parameters: { ...form.parameters },
    workflowName: form.workflowName,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Rebuilds the form from a stored value. Anything missing, of the wrong
 * type, or no longer a known choice keeps its default, so an old or damaged
 * row can never break the screen.
 */
export function restoreImageForm(stored: unknown): ImageForm {
  const form = defaultImageForm();
  if (!isRecord(stored)) return form;
  if (IMAGE_BACKENDS.some((backend) => backend.id === stored.backend))
    form.backend = stored.backend as ImageBackend;
  if (typeof stored.url === "string") form.url = stored.url;
  if (typeof stored.promptStyle === "string")
    form.promptStyle = stored.promptStyle;
  if (typeof stored.workflowName === "string" && stored.workflowName !== "")
    form.workflowName = stored.workflowName;
  if (isRecord(stored.templates)) {
    const templates = { ...form.templates };
    for (const id of TEMPLATE_IDS as readonly TemplateId[]) {
      const text = stored.templates[id];
      if (typeof text === "string") templates[id] = text;
    }
    form.templates = templates;
  }
  if (isRecord(stored.parameters)) {
    const parameters: Record<string, unknown> = { ...form.parameters };
    for (const key of Object.keys(DEFAULT_PARAMETERS)) {
      const value = stored.parameters[key];
      const fallback = (DEFAULT_PARAMETERS as unknown as Record<string, unknown>)[
        key
      ];
      if (typeof value !== typeof fallback) continue;
      if (typeof value === "number" && !Number.isFinite(value)) continue;
      parameters[key] = value;
    }
    form.parameters = parameters as unknown as GenerationParameters;
  }
  return form;
}

type FormDb = Pick<
  SQLiteDatabasePort,
  "execAsync" | "runAsync" | "getFirstAsync"
>;

/** Durable image settings form (single-row JSON, like the media toggles). */
export class SqliteImageFormStore {
  constructor(private readonly db: FormDb) {}

  initialize(): Promise<void> {
    return this.db.execAsync(`
CREATE TABLE IF NOT EXISTS media_image_form (
  id TEXT PRIMARY KEY NOT NULL,
  value_json TEXT NOT NULL CHECK (json_valid(value_json))
);`);
  }

  async load(): Promise<ImageForm> {
    const row = await this.db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM media_image_form WHERE id = ?",
      "form",
    );
    if (!row) return defaultImageForm();
    try {
      return restoreImageForm(JSON.parse(row.value_json));
    } catch {
      return defaultImageForm();
    }
  }

  async save(form: ImageForm): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO media_image_form (id, value_json) VALUES (?, ?)
       ON CONFLICT(id) DO UPDATE SET value_json = excluded.value_json`,
      "form",
      JSON.stringify(savedImageForm(form)),
    );
  }
}
