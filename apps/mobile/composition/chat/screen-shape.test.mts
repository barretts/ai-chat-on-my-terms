import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

// The chat screen was once a 5,974-line file that started the app, held
// the send path and rendered every settings page. It now wires hooks and
// components together. This keeps it that way
// (plans/architecture-refactor.md, step 1.8).
describe("the chat screen file", () => {
  it("stays under 800 lines and builds no store itself", async () => {
    const source = await readFile(
      new URL("./screen.tsx", import.meta.url),
      "utf8",
    );
    expect(source.split("\n").length).toBeLessThan(800);
    expect(source).not.toMatch(/new SQLite/);
    expect(source).not.toMatch(/CREATE (TABLE|INDEX)/i);
  });
});
