#!/usr/bin/env node
// Synthetic transport evidence only. This is not an AI model or part of the app.
const http = require("node:http");
const fs = require("node:fs");

const ports = (process.argv[2] || "8791,8792").split(",").map(Number);
const log = process.argv[3];
if (!log || ports.some((port) => !Number.isInteger(port) || port < 1024)) {
  throw new Error("Usage: node native-transport-fixture.cjs ports log.jsonl");
}
for (const port of ports) {
  const counts = { catalog: 0, completion: 0 };
  http
    .createServer((request, response) => {
      const path = new URL(request.url, `http://127.0.0.1:${port}`).pathname;
      if (path === "/__qa_counts") {
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify(counts));
        return;
      }
      if (path === "/v1/models") counts.catalog += 1;
      if (path === "/v1/chat/completions") counts.completion += 1;
      // Never record headers, keys, prompts, attachments, or request bodies.
      fs.appendFileSync(
        log,
        JSON.stringify({
          atUTC: new Date().toISOString(),
          port,
          method: request.method,
          path,
          counts: { ...counts },
        }) + "\n",
      );
      request.resume();
      if (path === "/v1/models") {
        response.setHeader("Content-Type", "application/json");
        response.end(
          JSON.stringify({
            object: "list",
            data: [{ id: "qa-transport-fixture", object: "model" }],
          }),
        );
      } else if (path === "/v1/chat/completions") {
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        response.write(
          `data: ${JSON.stringify({
            id: "qa-transport",
            object: "chat.completion.chunk",
            choices: [
              {
                index: 0,
                delta: {
                  role: "assistant",
                  content: "QA transport fixture received this synthetic request.",
                },
                finish_reason: null,
              },
            ],
          })}\n\n`,
        );
        response.end(
          `data: ${JSON.stringify({
            id: "qa-transport",
            object: "chat.completion.chunk",
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          })}\n\ndata: [DONE]\n\n`,
        );
      } else {
        response.writeHead(404).end();
      }
    })
    .listen(port, "127.0.0.1", () => {
      process.stdout.write(`QA transport fixture listening on 127.0.0.1:${port}\n`);
    });
}
