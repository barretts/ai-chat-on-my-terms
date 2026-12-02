import { describe, expect, it } from "vitest";
import {
  CORE_ML_IOS_ONLY,
  DEFAULT_PARAMETERS,
  DEFAULT_TEMPLATES,
  EXPRESSION_INTRO,
  EXPRESSION_PLACEHOLDERS,
  GALLERY_EMPTY_BODY,
  GALLERY_EMPTY_TITLE,
  SD_ASSETS,
  TIGHT_RAM,
  autoGenerateFromMessage,
  backendChoices,
  backendControls,
  defaultImageForm,
  deleteGalleryImage,
  deviceRamLine,
  discoveredUrl,
  drawSeed,
  fillTemplate,
  galleryPresentation,
  generationBlock,
  imageControlsOnMessages,
  onDeviceSection,
  openInChat,
  probeImageServer,
  promptFromStyle,
  promptStyleCount,
  reduceImageForm,
  requestDownload,
  ramGigabytes,
  resolveWorkflow,
  reviewOnce,
  workflowForRequest,
  serverTestReport,
  storageUsedLabel,
  tagStylePrompt,
  tightRamWarning,
  viewGalleryImage,
  visibleSdAssets,
  type GalleryImage,
  type TemplateId,
} from "./image-generation.ts";

const FULL_TEMPLATES: readonly TemplateId[] = [
  "face-only",
  "from-avatar",
  "outfit",
  "outfit-new-pose",
  "other",
];

describe("image generation screen", () => {
  it("hides message controls when enable is off and names the URL on the first failure", () => {
    expect(imageControlsOnMessages(false)).toBe(false);
    expect(imageControlsOnMessages(true)).toBe(true);
    const url = "http://10.0.0.8:7860";
    expect(
      generationBlock({
        enabled: true,
        backend: "a1111",
        url,
        tested: false,
        answered: false,
      }),
    ).toBe(`Could not reach ${url}.`);
    expect(serverTestReport(url, false)).toContain(url);
    expect(serverTestReport("http://127.0.0.1:7860", true)).toBe(
      "http://127.0.0.1:7860 answered.",
    );
  });

  it("reports a live probe as answered and a dead probe by its URL", async () => {
    const url = "http://127.0.0.1:7860";
    await expect(
      probeImageServer(url, async () => new Response(null, { status: 200 })),
    ).resolves.toBe(true);
    await expect(
      probeImageServer(url, async () => {
        throw new Error("down");
      }),
    ).resolves.toBe(false);
    expect(serverTestReport(url, false)).toBe(`Could not reach ${url}.`);
  });

  it("fills a discovered URL and still lets them edit it", () => {
    expect(
      discoveredUrl([
        { url: "http://127.0.0.1:7860", kind: "forge", alive: false },
        { url: "http://127.0.0.1:8188", kind: "comfyui", alive: true },
      ]),
    ).toBe("http://127.0.0.1:8188");
    const found = reduceImageForm(defaultImageForm(), {
      type: "find",
      url: "http://127.0.0.1:7860",
    });
    const edited = reduceImageForm(found, {
      type: "url",
      url: "http://192.168.1.9:7860",
    });
    expect(edited.url).toBe("http://192.168.1.9:7860");
    expect(edited.urlTested).toBe(false);
  });

  it("writes tags for an empty style and a sentence for Flux-style backends", () => {
    expect(
      promptFromStyle({
        scene: "red fox in snow",
        style: "",
        backend: "a1111",
      }),
    ).toEqual({ form: "tags", text: "red, fox, in, snow" });
    expect(tagStylePrompt("red fox in snow")).toBe("red, fox, in, snow");
    const sentence = "A red fox stands in the snow.";
    expect(
      promptFromStyle({ scene: "ignored", style: sentence, backend: "cloud" }),
    ).toEqual({ form: "sentence", text: sentence });
    expect(promptStyleCount("a".repeat(400))).toBe("300/300");
    expect(
      reduceImageForm(defaultImageForm(), {
        type: "style",
        text: "b".repeat(350),
      }).promptStyle,
    ).toHaveLength(300);
    expect(
      reduceImageForm(defaultImageForm(), { type: "reset-style" }).promptStyle,
    ).toBe("");
  });

  it("keeps Core ML on iOS and hides it elsewhere in one sentence", () => {
    expect(backendChoices("ios").map((backend) => backend.id)).toEqual([
      "a1111",
      "comfyui",
      "coreml",
      "cloud",
    ]);
    expect(backendChoices("other").map((backend) => backend.id)).not.toContain(
      "coreml",
    );
    expect(onDeviceSection("ios")).toEqual({ visible: true });
    expect(onDeviceSection("other")).toEqual({
      visible: false,
      sentence: CORE_ML_IOS_ONLY,
    });
    expect(
      reduceImageForm(defaultImageForm(), {
        type: "backend",
        backend: "coreml",
        platform: "other",
      }).backend,
    ).toBe("a1111");
  });

  it("marks the AUTOMATIC1111 sampler block inactive under ComfyUI", () => {
    const comfy = backendControls("comfyui");
    expect(comfy.workflow).toBe(true);
    expect(comfy.samplerBlock).toBe("inactive");
    expect(comfy.knobs).toEqual([]);
    expect(backendControls("a1111").samplerBlock).toBe("active");
    expect(backendControls("coreml").knobs).toEqual(["steps", "size", "seed"]);
    expect(backendControls("coreml").knobs).not.toContain("sampler");
    expect(backendControls("cloud").note).toMatch(/keys already stored/);
    const persona = { name: "persona-json", definition: { nodes: {} } };
    const selected = { name: "comfy-default", definition: {} };
    expect(
      resolveWorkflow({
        backend: "comfyui",
        personaWorkflow: persona,
        selected,
      }),
    ).toEqual({ workflow: persona, overridden: true });
    expect(
      resolveWorkflow({
        backend: "a1111",
        personaWorkflow: persona,
        selected,
      }).workflow,
    ).toBe(selected);
  });
});

describe("gallery and on-device checkpoints", () => {
  it("opens a fixture image onto the fixture message and deletes it", () => {
    const fixture: GalleryImage = {
      id: "img-1",
      conversationId: "conv-1",
      messageId: "msg-fixture",
      prompt: "a red fox",
    };
    expect(galleryPresentation([]).title).toBe(GALLERY_EMPTY_TITLE);
    expect(galleryPresentation([]).body).toBe(GALLERY_EMPTY_BODY);
    expect(galleryPresentation([fixture]).empty).toBe(false);
    expect(viewGalleryImage(fixture)).toEqual({
      id: "img-1",
      prompt: "a red fox",
    });
    expect(openInChat(fixture)).toEqual({
      conversationId: "conv-1",
      messageId: "msg-fixture",
    });
    expect(deleteGalleryImage([fixture], fixture.id)).toEqual([]);
  });

  it("warns that 5.7 GB SDXL is tight on a 12 GB phone and still downloads", () => {
    const sdxl = SD_ASSETS.find((asset) => asset.id === "sdxl");
    expect(sdxl?.name).toBe("SDXL Base 1.0 (Apple)");
    expect(sdxl?.sizeGb).toBe(5.7);
    expect(sdxl ? tightRamWarning(sdxl, 12) : null).toBe(TIGHT_RAM);
    expect(SD_ASSETS.map((asset) => asset.name)).toEqual([
      "Stable Diffusi…",
      "LCM-LoRA (S…",
      "SD VAE FT-MSE",
      "SDXL Base 1.0 (Apple)",
    ]);
    expect(JSON.stringify(SD_ASSETS)).not.toMatch(
      /free tier|Pro unlock|\bFREE\b/i,
    );
    const warned = reduceImageForm(defaultImageForm(), {
      type: "download",
      id: "sdxl",
      ramGb: 12,
      confirmed: false,
    });
    expect(warned.downloadedIds).not.toContain("sdxl");
    expect(warned.downloadWarning).toBe(TIGHT_RAM);
    const downloaded = reduceImageForm(warned, {
      type: "download",
      id: "sdxl",
      ramGb: 12,
      confirmed: true,
    });
    expect(downloaded.downloadedIds).toContain("sdxl");
    const small = requestDownload({
      asset: SD_ASSETS[0]!,
      ramGb: 12,
      confirmed: false,
      downloadedIds: [],
    });
    expect(small.warning).toBeNull();
    expect(small.downloadedIds).toContain("sd-checkpoint");
    expect(storageUsedLabel([])).toBe("0 MB");
    expect(deviceRamLine("ios", 12)).toBe("iPhone · 12 GB RAM");
    expect(visibleSdAssets("lora", "all").map((asset) => asset.id)).toEqual([
      "lcm-lora",
    ]);
    expect(visibleSdAssets("", "vae").map((asset) => asset.id)).toEqual([
      "sd-vae",
    ]);
  });
});

describe("expression templates and parameters", () => {
  it("resets each fully transcribed template and restores a cleared field", () => {
    expect(DEFAULT_TEMPLATES["face-only"]).toHaveLength(197);
    expect(DEFAULT_TEMPLATES["from-avatar"]).toHaveLength(234);
    expect(DEFAULT_TEMPLATES.outfit).toHaveLength(187);
    expect(DEFAULT_TEMPLATES["outfit-new-pose"]).toHaveLength(265);
    expect(DEFAULT_TEMPLATES.other).toHaveLength(85);
    const pose = DEFAULT_TEMPLATES["face-and-pose"];
    const tailAt = pose.lastIndexOf("in the");
    expect(pose.endsWith("in the")).toBe(true);
    expect(pose.slice(tailAt + "in the".length)).toBe("");
    expect(DEFAULT_TEMPLATES["face-and-free-pose"].endsWith("staying")).toBe(
      true,
    );
    let form = defaultImageForm();
    for (const id of FULL_TEMPLATES) {
      form = reduceImageForm(form, { type: "template", id, text: "custom" });
      expect(form.templates[id]).toBe("custom");
      form = reduceImageForm(form, { type: "reset-template", id });
      expect(form.templates[id]).toBe(DEFAULT_TEMPLATES[id]);
      form = reduceImageForm(form, { type: "template", id, text: "   " });
      expect(form.templates[id]).toBe(DEFAULT_TEMPLATES[id]);
    }
    const found = new Set<string>();
    for (const text of Object.values(DEFAULT_TEMPLATES)) {
      expect(text).not.toMatch(/%PROMPT%|%LORA%|%LORA_WEIGHT%/);
      for (const match of text.matchAll(/\{[a-z]+\}/g)) found.add(match[0]);
    }
    expect([...found].sort()).toEqual([...EXPRESSION_PLACEHOLDERS].sort());
    expect(EXPRESSION_INTRO).toMatch(/white background/i);
    expect(EXPRESSION_INTRO).toContain("Remove background");
  });

  it("uses the outfit template and does not change clothing for face only", () => {
    expect(fillTemplate("outfit", { outfit: "a linen shirt" })).toContain(
      "Change only the clothing to: a linen shirt",
    );
    expect(fillTemplate("outfit", { outfit: "a linen shirt" })).toContain(
      "Keep the same character, face, hair, pose and framing",
    );
    expect(DEFAULT_TEMPLATES["face-only"]).not.toMatch(/clothing/i);
    expect(DEFAULT_TEMPLATES["face-only"]).not.toMatch(/change the outfit/i);
    const painted = fillTemplate(
      "face-only",
      { expression: "a quiet smile" },
      DEFAULT_TEMPLATES,
      true,
    );
    expect(painted).toContain("a quiet smile");
    expect(painted).toContain("White background.");
  });

  it("resets parameters, repeats a fixed seed, and draws a new seed for −1", () => {
    const changed = reduceImageForm(defaultImageForm(), {
      type: "parameters",
      patch: {
        negativePrompt: "blur",
        steps: 40,
        cfgScale: 3,
        width: 768,
        height: 768,
        seed: 7,
        batchSize: 4,
        sampler: "Euler a",
        scheduler: "Automatic",
        restoreFaces: true,
        tiling: true,
      },
    });
    expect(
      reduceImageForm(changed, { type: "reset-parameters" }).parameters,
    ).toEqual(DEFAULT_PARAMETERS);
    expect(DEFAULT_PARAMETERS).toMatchObject({
      negativePrompt: "blurry, bad quality, worst quality, low quality.",
      steps: 20,
      cfgScale: 7,
      width: 512,
      height: 512,
      seed: -1,
      batchSize: 1,
      sampler: "Euler a",
      scheduler: "Automatic",
      restoreFaces: false,
      tiling: false,
    });
    expect(drawSeed(-1, () => 4)).toBe(4);
    expect(drawSeed(-1, () => 9)).toBe(9);
    expect(drawSeed(7, () => 1)).toBe(7);
    expect(drawSeed(7, () => 99)).toBe(7);
    const selected = { name: "comfy-default", definition: {} };
    expect(
      workflowForRequest({
        form: defaultImageForm(),
        selected,
        personaWorkflow: null,
        random: () => 42,
      }).workflow.definition,
    ).toMatchObject({
      steps: 20,
      cfgScale: 7,
      width: 512,
      height: 512,
      seed: 42,
      samplerName: "Euler a",
      scheduler: "Automatic",
      batchSize: 1,
      restoreFace: false,
      tiling: false,
    });
    const fixed = defaultImageForm();
    fixed.parameters = { ...fixed.parameters, seed: 7 };
    expect(
      workflowForRequest({
        form: fixed,
        selected,
        personaWorkflow: null,
        random: () => 99,
      }).workflow.definition.seed,
    ).toBe(7);
    const comfy = { ...defaultImageForm(), backend: "comfyui" as const };
    const graph = {
      name: "graph",
      definition: { workflow: { kind: "saved", name: "graph" } },
    };
    expect(
      workflowForRequest({
        form: comfy,
        selected: graph,
        personaWorkflow: null,
        random: () => 1,
      }).workflow.definition,
    ).toEqual(graph.definition);
    expect(ramGigabytes(12 * 1024 ** 3)).toBe(12);
    expect(ramGigabytes(null)).toBe(12);
  });

  it("shows the filled prompt once and skips auto-generate without an image prompt", () => {
    const waiting = reviewOnce({
      review: true,
      filled: "red, fox",
      draft: null,
      accepted: false,
    });
    expect(waiting).toEqual({ draft: "red, fox", send: null });
    const edited = reviewOnce({
      review: true,
      filled: "red, fox",
      draft: "red fox, snow",
      accepted: true,
    });
    expect(edited).toEqual({ draft: null, send: "red fox, snow" });
    expect(
      reviewOnce({
        review: false,
        filled: "red, fox",
        draft: null,
        accepted: false,
      }),
    ).toEqual({ draft: null, send: "red, fox" });
    expect(
      autoGenerateFromMessage({
        enabled: true,
        autoGenerate: false,
        message: "Image prompt: a red fox",
      }).run,
    ).toBe(false);
    expect(
      autoGenerateFromMessage({
        enabled: true,
        autoGenerate: true,
        message: "Hello there",
      }),
    ).toEqual({ run: false, prompt: null });
    expect(
      autoGenerateFromMessage({
        enabled: true,
        autoGenerate: true,
        message: "Sure.\nImage prompt: a red fox",
      }),
    ).toEqual({ run: true, prompt: "a red fox" });
  });
});
