import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test, expect, type Page } from "@playwright/test";
import {
  backToSettings,
  checkServer,
  chooseServerModel,
  openChat,
  openSettings,
  saveServer,
  send,
  startServer,
} from "./settings-servers";

// The one-person chat from end to end against a real streaming server on
// this machine: add a server, choose its model, send, read the streamed
// reply, regenerate, stop a reply part-way, reload, and send again. This is
// the behaviour the chat screen refactor must leave unchanged
// (plans/architecture-refactor.md, step 0.2).

type Seen = { prompt: string; closedEarly: boolean };

/** OpenAI-compatible server. A prompt containing "hold" streams one piece and then waits. */
async function startModelServer() {
  const seen: Seen[] = [];
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
  };
  const delta = (content: string) =>
    `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`;
  const server: Server = createServer((request, response) => {
    if (request.method === "OPTIONS") {
      response.writeHead(204, headers).end();
      return;
    }
    if (request.method === "GET" && request.url?.endsWith("/models")) {
      response
        .writeHead(200, { ...headers, "content-type": "application/json" })
        .end(JSON.stringify({ data: [{ id: "solo-model" }] }));
      return;
    }
    if (
      request.method === "POST" &&
      request.url?.endsWith("/chat/completions")
    ) {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          messages?: { role: string; content: unknown }[];
        };
        const last = (body.messages ?? [])
          .filter((message) => message.role === "user")
          .at(-1);
        const prompt =
          typeof last?.content === "string"
            ? last.content
            : JSON.stringify(last?.content ?? "");
        const entry: Seen = { prompt, closedEarly: false };
        seen.push(entry);
        response.writeHead(200, {
          ...headers,
          "content-type": "text/event-stream",
        });
        if (prompt.includes("hold")) {
          response.write(delta("Partial answer "));
          response.on("close", () => {
            entry.closedEarly = true;
          });
          return;
        }
        response.write(delta(`Reply ${seen.length} `));
        response.write(delta(`to: ${prompt}`));
        response.end(
          `data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n`,
        );
      });
      return;
    }
    response.writeHead(404, headers).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    seen,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

const stop = (page: Page) =>
  page.locator('[aria-label="Stop response"]:not([disabled])').first();

/** After a reload a phone shows the chat list; the chat is the row that carries its first message or title. */
async function reopenChat(page: Page): Promise<void> {
  const message = page.getByRole("textbox", { name: "Message", exact: true });
  const firstQuestion = page.getByText("First question", { exact: true });
  // The chat title repeats the first message in a heading that can be hidden.
  await expect(
    message.or(firstQuestion).filter({ visible: true }).first(),
  ).toBeVisible({
    timeout: 120_000,
  });
  if (!(await message.isVisible())) await openChat(page);
  await expect(message).toBeVisible();
}

test("one-person chat: send, stream, regenerate, stop part-way, reload and send again", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const model = await startModelServer();
  try {
    await openSettings(page);
    await startServer(page, "JAN AI");
    await page
      .getByRole("textbox", { name: "Connection name", exact: true })
      .fill("Solo fixture");
    await page
      .getByRole("textbox", { name: "Server host", exact: true })
      .fill(model.origin);
    await saveServer(page);
    await backToSettings(page);
    await checkServer(page, "Solo fixture");
    await chooseServerModel(page, "solo-model", {
      allowHttp: true,
      server: "Solo fixture",
    });
    await openChat(page);

    // Send and read the streamed reply.
    await send(page, "First question");
    await expect(
      page.getByText("Reply 1 to: First question", { exact: true }),
    ).toBeVisible();
    await expect(stop(page)).toHaveCount(0);

    // Regenerate asks the server again for the same message.
    await page
      .getByRole("button", { name: "Regenerate", exact: true })
      .last()
      .click();
    await expect(
      page.getByText("Reply 2 to: First question", { exact: true }),
    ).toBeVisible();
    expect(model.seen.map((entry) => entry.prompt)).toEqual([
      "First question",
      "First question",
    ]);

    // Stop part-way: the text so far stays, the request ends, Send comes back.
    await send(page, "Please hold");
    await expect(page.getByText(/Partial answer/).first()).toBeVisible();
    await stop(page).click();
    await expect(stop(page)).toHaveCount(0);
    await expect(page.getByText(/Partial answer/).first()).toBeVisible();
    await expect(
      page.getByText("Response stopped", { exact: true }),
    ).toBeVisible();
    await expect.poll(() => model.seen.at(-1)?.closedEarly).toBe(true);

    // Reload: the chat, its messages and its server are all still there.
    await page.reload();
    await reopenChat(page);
    const shown = (text: string | RegExp) =>
      page
        .getByText(text, typeof text === "string" ? { exact: true } : {})
        .filter({ visible: true })
        .first();
    await expect(shown("First question")).toBeVisible();
    await expect(shown(/^Reply [12] to: First question$/)).toBeVisible();
    await expect(shown("Please hold")).toBeVisible();
    await expect(shown("Response stopped")).toBeVisible();

    const before = model.seen.length;
    await send(page, "After reload");
    await expect(
      page.getByText(`Reply ${before + 1} to: After reload`, { exact: true }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await model.close();
  }
});
