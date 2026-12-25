import { describe, expect, it } from "vitest";
import { curatedCatalog } from "../src/index.js";
import {
  appleIntelligenceCard,
  appleModelCard,
  catalogViewDefaults,
  defaultHuggingFaceBrowseFilters,
  deviceOffersAppleIntelligence,
  engineChoices,
  engineSubtitle,
  filterHuggingFaceBrowse,
  groupModelsByFamily,
  isUnreachableServerError,
  modelSelectionLabel,
  ramStatusLine,
  selectOnDeviceEngine,
  serverModelListState,
  variantBadgeLabels,
} from "../src/index.js";

describe("on-device engine, empty server, and catalog", () => {
  it("switches the engine subtitle between GGUF and MLX only where MLX is offered", () => {
    expect(engineSubtitle("gguf")).toBe("Engine: GGUF");
    expect(
      engineChoices({ appleSilicon: false }).map((item) => item.title),
    ).toEqual(["GGUF"]);
    expect(selectOnDeviceEngine("mlx", { appleSilicon: false })).toBe("gguf");
    const mlx = engineChoices({ appleSilicon: true });
    expect(mlx.map((item) => item.title)).toEqual(["GGUF", "MLX"]);
    expect(engineSubtitle("mlx")).toBe("Engine: MLX");
    expect(selectOnDeviceEngine("mlx", { appleSilicon: true })).toBe("mlx");
    expect(
      JSON.stringify(mlx) + engineSubtitle("gguf") + engineSubtitle("mlx"),
    ).not.toMatch(/fllama/i);
  });

  it("shows an unreachable server as no models available and offers Test", () => {
    const empty = serverModelListState(false);
    expect(empty).toEqual({
      kind: "unreachable",
      title: "No models available",
      detail: "This server could not be reached.",
      action: "Test",
    });
    if (empty.kind !== "unreachable") throw new Error("expected unreachable");
    expect(`${empty.detail} ${empty.title}`).not.toMatch(
      /zero models|you have no|no models yet/i,
    );
    expect(serverModelListState(true)).toEqual({ kind: "ready" });
    expect(
      isUnreachableServerError({
        code: "offline",
        message: "HTTP connection failed.",
      }),
    ).toBe(true);
    expect(
      isUnreachableServerError({
        code: "timeout",
        message: "HTTP request timed out",
      }),
    ).toBe(true);
    expect(
      isUnreachableServerError({ code: "unauthorized", message: "401" }),
    ).toBe(false);
    expect(isUnreachableServerError(new Error("HTTP connection failed."))).toBe(
      true,
    );
  });

  it("shows Apple Intelligence only when the device has it and selects that name", () => {
    expect(appleIntelligenceCard(false)).toBeNull();
    expect(
      deviceOffersAppleIntelligence({ os: "ios", modelName: "iPhone 14" }),
    ).toBe(false);
    expect(
      deviceOffersAppleIntelligence({ os: "ios", modelName: "iPhone 15" }),
    ).toBe(false);
    expect(
      deviceOffersAppleIntelligence({
        os: "android",
        modelName: "iPhone 16 Pro",
      }),
    ).toBe(false);
    expect(
      deviceOffersAppleIntelligence({
        os: "ios",
        modelName: "iPhone 16",
        reported: false,
      }),
    ).toBe(false);
    expect(
      deviceOffersAppleIntelligence({ os: "ios", modelName: "iPhone 16 Pro" }),
    ).toBe(true);
    const card = appleIntelligenceCard(true);
    expect(card?.detail).toBe("Built into this device");
    expect(modelSelectionLabel(card, "Qwen")).toBe("Apple Intelligence");
    expect(modelSelectionLabel(null, "Qwen")).toBe("Qwen");
  });

  it("builds the Apple model card from what the device reports", () => {
    expect(appleModelCard(null)).toBeNull();
    expect(appleModelCard({ status: "unsupported-os" })).toBeNull();
    expect(appleModelCard({ status: "device-not-eligible" })).toBeNull();
    expect(appleModelCard({ status: "not-enabled" })).toMatchObject({
      usable: false,
      detail: "Turn on Apple Intelligence in Settings to use this model.",
    });
    expect(appleModelCard({ status: "model-not-ready" })?.usable).toBe(false);
    expect(
      appleModelCard({
        status: "available",
        variant: "core-advanced",
        contextSize: 8192,
      }),
    ).toEqual({
      id: "apple-intelligence",
      name: "Apple Intelligence",
      detail:
        "AFM 3 Core Advanced · 20B parameters · Runs on this device · 8K context",
      usable: true,
    });
    expect(
      appleModelCard({
        status: "available",
        variant: "core",
        variantName: "AFM 3 Core",
        contextSize: 8192,
      })?.detail,
    ).toBe("AFM 3 Core · Runs on this device · 8K context");
    // iOS 26 does not say which variant it runs.
    expect(
      appleModelCard({ status: "available", contextSize: 4096 })?.detail,
    ).toBe("Runs on this device · 4K context");
  });

  it("groups a Qwen-style family with quant, reasoning, and image badges and no Pro mark", () => {
    expect(catalogViewDefaults).toEqual({
      downloadedOnly: false,
      group: true,
      format: "all",
    });
    const qwen = groupModelsByFamily(
      curatedCatalog.models.filter((model) => /qwen\s*3\.5/i.test(model.name)),
    );
    expect(qwen).toHaveLength(1);
    expect(qwen[0]).toMatchObject({ name: "Qwen 3.5" });
    expect(qwen[0]!.count).toBeGreaterThan(1);
    expect(qwen[0]!.sizeLabel).toMatch(/GB/);
    const four = curatedCatalog.models.find(
      (model) => model.id === "qwen/qwen3.5-4b-q4_k_m",
    );
    expect(four).toBeDefined();
    expect(variantBadgeLabels(four!)).toEqual(["Q4_K_M", "Reasoning"]);
    expect(
      variantBadgeLabels({
        ...four!,
        capabilities: { ...four!.capabilities, vision: "yes" },
      }),
    ).toContain("Images");
    expect(variantBadgeLabels(four!).join(" ")).not.toMatch(
      /\bPro\b|\$|price/i,
    );
    expect(ramStatusLine({ ramBytes: 12_000_000_000, mlxReady: true })).toBe(
      "12 GB RAM · MLX ready",
    );
    expect(ramStatusLine({ ramBytes: null, mlxReady: true })).toBeNull();
  });

  it("browses Hugging Face with chat and compatible filters on and no API key", () => {
    expect(defaultHuggingFaceBrowseFilters).toEqual({
      chat: true,
      compatible: true,
    });
    const rows = [
      { repository: "a/chat", author: "a", chat: true, compatible: true },
      { repository: "b/other", author: "b", chat: false, compatible: true },
      { repository: "c/raw", author: "c", chat: true, compatible: false },
    ];
    expect(filterHuggingFaceBrowse(rows).map((row) => row.repository)).toEqual([
      "a/chat",
    ]);
    expect(
      filterHuggingFaceBrowse(rows, { chat: false, compatible: false }),
    ).toHaveLength(3);
    expect(JSON.stringify(rows)).not.toMatch(/api[_-]?key|token|\$|Pro/);
  });
});
