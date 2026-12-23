# NInfer server patches

These two patches are changes to an external C++ model server (NInfer), not to this repository and not to any npm package. They are kept as a record of what the app expects from that server. Nothing in the build applies them; `patches/` at the repository root holds only the pnpm patches wired in `package.json` (`pnpm.patchedDependencies`).

| Patch | What it changes in NInfer | Why the app cares |
| --- | --- | --- |
| [context-metadata.patch](context-metadata.patch) | Adds the active context size to the model-list and model-detail responses (`src/serve/openai_schema.*`). | Automatic context-window detection; see [troubleshooting](../../troubleshooting.md). |
| [workspace-tool-parser.patch](workspace-tool-parser.patch) | XML tool-call parser and chat-template changes (`src/serve/tool_call_parser.cpp` and tests). | Workspace file tool calls; see [chat workspace files](../../chat-workspace-files.md). |

Apply them from an NInfer checkout with `git apply <patch>`. They were written against the NInfer tree in use on 2026-10-09 (commit `4779aac` in this repository added them) and have not been checked against later NInfer versions.
