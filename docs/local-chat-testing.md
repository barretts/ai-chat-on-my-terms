# Local chat tests on Windows

From the repository root, use Node 24 with the workspace dependencies installed.
With Ollama running and `qwen3-vl:2b` installed, run the live check in PowerShell.

```powershell
ollama list
npm run test:chat:local
```

To use a different installed model, set `LOCALLAB_LIVE_MODEL` to its exact name.
For llama.cpp or LM Studio, start the local OpenAI-compatible server and set
both variables in the same PowerShell session. For example, with llama.cpp on port 8080,

```powershell
$env:LOCALLAB_LIVE_API_BASE = 'http://127.0.0.1:8080/v1'
$env:LOCALLAB_LIVE_MODEL = (Invoke-RestMethod "$env:LOCALLAB_LIVE_API_BASE/models").data[0].id
npm run test:chat:local
```

The check sends synthetic prompts to a loopback server without credentials.
It uses an in-memory SQLite database and the app's compatible provider, advanced
chat engine and group driver. It checks for a visible streamed solo answer,
then a user message followed by Ada and Grace, saved participant IDs in order,
and a completed round. It prints replies for inspection. Wording varies.
The test allows ten minutes, including model loading. A reasoning model can
exhaust the 2,048-token reply budget before emitting visible text.

Run the deterministic checks separately for Stop during startup, selection
and generation, overlapping turns, speaker attribution and failed seats.
These need no server or model.

```powershell
.\node_modules\.bin\vitest.cmd run --exclude "tmp/**" apps/mobile/composition/chat apps/mobile/features/group-chat apps/mobile/features/group-setup apps/mobile/features/group-bench packages/chat/engine/core/test packages/chat/engine/advanced/test
.\node_modules\.bin\tsx.cmd --test packages/groups/*/test/*.test.ts
```

The live check runs one model serially. It bypasses the phone UI and native model loader.
