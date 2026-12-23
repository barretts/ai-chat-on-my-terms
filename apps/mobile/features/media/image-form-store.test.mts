import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { SqliteBindValue } from "@locallab/storage-sqlite-core";
import {
  SqliteImageFormStore,
  restoreImageForm,
  savedImageForm,
} from "./image-form-store";
import { defaultImageForm, type ImageForm } from "./image-generation";

function database() {
  const native = new DatabaseSync(":memory:");
  return {
    native,
    port: {
      execAsync: async (sql: string) => {
        native.exec(sql);
      },
      runAsync: async (sql: string, ...params: SqliteBindValue[]) =>
        native.prepare(sql).run(...params),
      getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
        (native.prepare(sql).get(...params) as T | undefined) ?? null,
    },
  };
}

function edited(): ImageForm {
  const form = defaultImageForm();
  return {
    ...form,
    backend: "comfyui",
    url: "http://192.168.1.20:8188",
    promptStyle: "watercolor",
    workflowName: "portrait",
    templates: { ...form.templates, other: "A custom template" },
    parameters: { ...form.parameters, steps: 31, tiling: true, sampler: "dpm" },
    // One visit's state: must not come back.
    urlTested: true,
    urlAnswered: true,
    testMessage: "Connected",
    findMessage: "Found a server",
    pendingDownloadId: "model-1",
    downloadWarning: "Large download",
    reviewDraft: "draft",
    reviewSent: "sent",
  };
}

describe("image settings form", () => {
  it("opens with the defaults when nothing was saved", async () => {
    const store = new SqliteImageFormStore(database().port);
    await store.initialize();
    expect(await store.load()).toEqual(defaultImageForm());
  });

  it("keeps what was typed and chosen, and drops one visit's state", async () => {
    const { port } = database();
    const store = new SqliteImageFormStore(port);
    await store.initialize();
    const form = edited();
    await store.save(form);

    const reopened = await new SqliteImageFormStore(port).load();
    expect(savedImageForm(reopened)).toEqual(savedImageForm(form));
    expect(reopened).toMatchObject({
      urlTested: false,
      urlAnswered: false,
      testMessage: "",
      findMessage: "",
      pendingDownloadId: null,
      downloadWarning: null,
      reviewDraft: null,
      reviewSent: null,
    });
  });

  it("saves the latest edit over the previous one", async () => {
    const { port } = database();
    const store = new SqliteImageFormStore(port);
    await store.initialize();
    await store.save(edited());
    await store.save({ ...edited(), url: "http://192.168.1.21:7860" });
    expect((await store.load()).url).toBe("http://192.168.1.21:7860");
  });

  it("falls back to defaults for unknown choices and wrong types", () => {
    const defaults = defaultImageForm();
    const restored = restoreImageForm({
      backend: "midjourney",
      url: 42,
      promptStyle: null,
      workflowName: "",
      templates: { other: 7, "face-only": "kept", unknown: "ignored" },
      parameters: { steps: "many", cfgScale: Number.NaN, seed: 9, extra: 1 },
    });
    expect(restored.backend).toBe(defaults.backend);
    expect(restored.url).toBe(defaults.url);
    expect(restored.promptStyle).toBe(defaults.promptStyle);
    expect(restored.workflowName).toBe(defaults.workflowName);
    expect(restored.templates).toEqual({
      ...defaults.templates,
      "face-only": "kept",
    });
    expect(restored.parameters).toEqual({ ...defaults.parameters, seed: 9 });
    for (const damaged of [null, "text", [], 3])
      expect(restoreImageForm(damaged)).toEqual(defaults);
  });

  it("opens with the defaults when the stored row cannot be read", async () => {
    const { native, port } = database();
    const store = new SqliteImageFormStore(port);
    await store.initialize();
    native
      .prepare(
        "INSERT INTO media_image_form (id, value_json) VALUES ('form', ?)",
      )
      .run("[1,2,3]");
    expect(await store.load()).toEqual(defaultImageForm());
  });
});
