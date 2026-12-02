import { describe, expect, it, vi } from "vitest";
import {
  BUILD_YOUR_OWN,
  SEARCH_OFF_MESSAGE,
  SHORTCUT_APP_NAME,
  SHORTCUT_PATHS,
  SHORTCUT_SAMPLES,
  SHORTCUT_SCHEME,
  TWEET_LENGTH,
} from "./catalog";
import {
  handleShortcutUrl,
  incomingShortcutUrl,
  parseShortcutLink,
  unexpectedShortcutParams,
  type ShortcutModel,
  type ShortcutPorts,
  type ShortcutVoiceOpen,
} from "./handler";

const local: ShortcutModel = {
  id: "fixture-local",
  name: "Local fixture",
  place: "local",
};
const lan: ShortcutModel = {
  id: "desk-model",
  name: "Desk",
  place: "lan",
};

function ports(
  overrides: Partial<ShortcutPorts> = {},
): ShortcutPorts & {
  copied: string[];
  spoken: string[];
  opened: string[];
  published: string[];
  search: ReturnType<typeof vi.fn>;
  pickModel: ReturnType<typeof vi.fn>;
  complete: ReturnType<typeof vi.fn>;
} {
  const copied: string[] = [];
  const spoken: string[] = [];
  const opened: string[] = [];
  const published: string[] = [];
  const search = vi.fn(async () => "provider result");
  const pickModel = vi.fn(async (place: "local" | "remote") =>
    place === "local" ? local : lan,
  );
  const complete = vi.fn(
    async (input: { prompt: string; model: ShortcutModel }) =>
      `answer:${input.model.id}:${input.prompt}`,
  );
  const base: ShortcutPorts = {
    pickModel,
    complete,
    search,
    searchConfigured: async () => false,
    copy: async (text) => {
      copied.push(text);
    },
    speak: async (text) => {
      spoken.push(text);
    },
    openApp: async () => {
      opened.push("app");
    },
    openVoice: async () => {
      opened.push("voice");
    },
    publishNews: async (text) => {
      published.push(text);
    },
  };
  return Object.assign(base, overrides, {
    copied,
    spoken,
    opened,
    published,
    search: overrides.search ?? search,
    pickModel: overrides.pickModel ?? pickModel,
    complete: overrides.complete ?? complete,
  });
}

describe("shortcut catalog", () => {
  it("uses this app's scheme and name on the six sample URLs", () => {
    expect(SHORTCUT_SCHEME).toBe("locallab");
    expect(SHORTCUT_SCHEME).not.toBe("lmmini");
    expect(SHORTCUT_PATHS).toEqual([
      "/search",
      "/voice",
      "/ask",
      "/summarize",
      "/translate",
      "/news",
    ]);
    expect(SHORTCUT_SAMPLES.map((sample) => sample.path)).toEqual([
      ...SHORTCUT_PATHS,
    ]);
    expect(BUILD_YOUR_OWN).toEqual([
      "Ask",
      "Start Voice Chat",
      "Search",
      "Summarize",
      "Translate",
      "Generate News Brief",
    ]);
    const ask = SHORTCUT_SAMPLES.find((sample) => sample.action === "ask");
    expect(ask?.title).toBe(`Ask ${SHORTCUT_APP_NAME} (on-device)`);
    expect(ask?.url).toBe(
      "locallab://shortcut/ask?prompt=YOUR_PROMPT&onDevice=1&speak=1",
    );
    expect(
      SHORTCUT_SAMPLES.find((sample) => sample.action === "search")?.blurb,
    ).toContain("default");
    const text = SHORTCUT_SAMPLES.map(
      (sample) => `${sample.title}\n${sample.detail}\n${sample.url}\n${sample.blurb}`,
    ).join("\n");
    expect(text).not.toMatch(/LM Mini|lmmini:\/\/|\$|FREE|Get Pro|Pro Search/);
    for (const sample of SHORTCUT_SAMPLES) {
      expect(sample.url.startsWith("locallab://shortcut/")).toBe(true);
      expect(parseShortcutLink(sample.url)?.action).toBe(sample.action);
    }
  });
});

describe("shortcut URL handler", () => {
  it("asks a local model, reads the answer, and copies it", async () => {
    const used = ports();
    const sample = SHORTCUT_SAMPLES.find((item) => item.action === "ask");
    const outcome = await handleShortcutUrl(sample?.url ?? "", used);
    expect(outcome).toMatchObject({
      status: "done",
      action: "ask",
      spoken: true,
      opensApp: true,
      modelId: "fixture-local",
      modelPlace: "local",
    });
    expect(used.pickModel).toHaveBeenCalledWith("local");
    expect(used.pickModel).not.toHaveBeenCalledWith("remote");
    expect(used.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: "YOUR_PROMPT",
        model: local,
      }),
    );
    expect(used.copied).toEqual([
      "answer:fixture-local:YOUR_PROMPT",
    ]);
    expect(used.spoken).toEqual(used.copied);
    expect(used.opened).toEqual(["app"]);
    expect(used.search).not.toHaveBeenCalled();
  });

  it("does not call a search provider when search is off", async () => {
    const used = ports();
    const outcome = await handleShortcutUrl(
      "locallab://shortcut/search?query=weather",
      used,
    );
    expect(outcome).toMatchObject({
      status: "search-off",
      action: "search",
      text: SEARCH_OFF_MESSAGE,
      spoken: true,
      opensApp: false,
    });
    expect(outcome.status === "search-off" && outcome.text).toMatch(
      /turn search on/i,
    );
    expect(used.search).not.toHaveBeenCalled();
    expect(used.pickModel).not.toHaveBeenCalled();
    expect(used.complete).not.toHaveBeenCalled();
    expect(used.copied).toEqual([SEARCH_OFF_MESSAGE]);
    expect(used.spoken).toEqual([SEARCH_OFF_MESSAGE]);
    expect(used.opened).toEqual([]);

    const quiet = ports();
    const silenced = await handleShortcutUrl(
      "locallab://shortcut/search?query=weather&speak=0",
      quiet,
    );
    expect(silenced.status).toBe("search-off");
    expect(quiet.search).not.toHaveBeenCalled();
    expect(quiet.spoken).toEqual([]);
    expect(quiet.copied).toEqual([SEARCH_OFF_MESSAGE]);
  });

  it("searches only after search is configured", async () => {
    const used = ports({ searchConfigured: async () => true });
    const outcome = await handleShortcutUrl(
      "locallab://shortcut/search?query=weather&speak=1",
      used,
    );
    expect(used.search).toHaveBeenCalledTimes(1);
    expect(used.search).toHaveBeenCalledWith("weather");
    expect(used.pickModel).not.toHaveBeenCalled();
    expect(used.complete).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({
      status: "done",
      text: "provider result",
      spoken: true,
      opensApp: false,
    });
    expect(used.copied).toEqual(["provider result"]);
    expect(used.spoken).toEqual(["provider result"]);
  });

  it("answers from a cloud model without opening the app", async () => {
    const cloud: ShortcutModel = {
      id: "cloud-model",
      name: "Cloud",
      place: "cloud",
    };
    const used = ports({
      pickModel: vi.fn(async () => cloud),
    });
    const outcome = await handleShortcutUrl(
      "locallab://shortcut/ask?prompt=Hello&onDevice=0",
      used,
    );
    expect(outcome).toMatchObject({
      status: "done",
      opensApp: false,
      modelPlace: "cloud",
      spoken: false,
    });
    expect(used.opened).toEqual([]);
    expect(used.copied).toEqual(["answer:cloud-model:Hello"]);
    expect(used.spoken).toEqual([]);
  });

  it("opens voice chat and keeps the optional persona", async () => {
    const seen: ShortcutVoiceOpen[] = [];
    const used = ports({
      openVoice: async (input) => {
        seen.push(input);
      },
    });
    const outcome = await handleShortcutUrl(
      "locallab://shortcut/voice?onDevice=0&prompt=Hello&persona=Ada&conversationId=chat-1",
      used,
    );
    expect(outcome).toMatchObject({
      status: "done",
      action: "voice",
      text: "Voice chat is open.",
      spoken: false,
      opensApp: true,
    });
    expect(seen).toEqual([
      {
        onDevice: false,
        prompt: "Hello",
        persona: "Ada",
        conversationId: "chat-1",
      },
    ]);
    expect(used.copied).toEqual(["Voice chat is open."]);
    expect(used.spoken).toEqual([]);
    expect(used.complete).not.toHaveBeenCalled();
    expect(used.search).not.toHaveBeenCalled();
  });

  it("answers from a LAN model without opening the app", async () => {
    const used = ports();
    const outcome = await handleShortcutUrl(
      "locallab://shortcut/ask?prompt=Hello&onDevice=0&speak=1",
      used,
    );
    expect(outcome).toMatchObject({
      status: "done",
      opensApp: false,
      modelPlace: "lan",
      modelId: "desk-model",
      spoken: true,
    });
    expect(used.pickModel).toHaveBeenCalledTimes(1);
    expect(used.pickModel).toHaveBeenCalledWith("remote");
    expect(used.opened).toEqual([]);
    expect(used.copied).toEqual(["answer:desk-model:Hello"]);
    expect(used.spoken).toEqual(used.copied);
  });

  it("treats tweet as a short length", async () => {
    const complete = vi.fn(async () => "a".repeat(400));
    const used = ports({
      complete,
      pickModel: vi.fn(async (place: "local" | "remote") =>
        place === "remote" ? lan : null,
      ),
    });
    const outcome = await handleShortcutUrl(
      "locallab://shortcut/summarize?text=Hello&style=tweet",
      used,
    );
    expect(outcome.status).toBe("done");
    if (outcome.status !== "done") return;
    expect(outcome.text).toHaveLength(TWEET_LENGTH);
    expect(outcome.opensApp).toBe(false);
    expect(used.copied[0]).toHaveLength(TWEET_LENGTH);
    const prompt = complete.mock.calls[0]?.[0]?.prompt as string;
    expect(prompt).toContain(String(TWEET_LENGTH));
    expect(prompt).toContain("short length");
    expect(prompt).not.toMatch(/twitter|x\.com|network post/i);
    expect(used.search).not.toHaveBeenCalled();
  });

  it("refreshes a news brief onto the clipboard without a purchase", async () => {
    const used = ports({
      complete: vi.fn(async () => "Science and AI, briefly."),
    });
    const outcome = await handleShortcutUrl(
      "locallab://shortcut/news?topics=ai,science",
      used,
    );
    expect(outcome).toMatchObject({
      status: "done",
      action: "news",
      text: "Science and AI, briefly.",
    });
    expect(used.published).toEqual(["Science and AI, briefly."]);
    expect(used.copied).toEqual(["Science and AI, briefly."]);
    expect(JSON.stringify(outcome)).not.toMatch(/\$|purchase|Get Pro/);
  });

  it("refuses another product's scheme, extra paths, and unknown query names", async () => {
    const bomb = () => {
      throw new Error("port called");
    };
    const used = ports({
      pickModel: bomb,
      complete: bomb,
      search: bomb,
      searchConfigured: bomb,
      copy: bomb,
      speak: bomb,
      openApp: bomb,
      openVoice: bomb,
      publishNews: bomb,
    });
    const rejected = [
      "lmmini://shortcut/ask?prompt=Hi&onDevice=1&speak=1",
      "locallab://shortcut/arena",
      "locallab://shortcut/widget",
      "locallab://widget/search?query=Hi",
      "locallab://shortcut/ask?prompt=Hi&onDevice=1&speak=1&purchase=1",
      "https://example.com/shortcut/ask?prompt=Hi",
    ];
    for (const url of rejected) {
      expect(parseShortcutLink(url)).toBeNull();
      await expect(handleShortcutUrl(url, used)).resolves.toEqual({
        status: "refused",
        reason: "malformed",
      });
    }
    const raw = "locallab://shortcut/ask?prompt=Hi&purchase=1";
    expect(incomingShortcutUrl(raw, { action: "ask", prompt: "Hi" })).toBe(raw);
    expect(
      unexpectedShortcutParams({
        action: "ask",
        prompt: "Hi",
        purchase: "1",
      }),
    ).toBe(true);
    expect(
      unexpectedShortcutParams({
        action: "ask",
        prompt: "Hi",
        onDevice: "1",
        speak: "1",
      }),
    ).toBe(false);
  });
});
