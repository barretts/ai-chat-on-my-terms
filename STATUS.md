# Status

The single current record for this repository. It replaces `handoff.md` and `STATUS-2026-11-03.md` (both now point here; their full text is in git history before this commit). Update it in the same commit as each completed item.

Last updated: 2026-12-28.

## Release state

Paid readiness, reviewed 2026-12-24 by reading only: nothing in the app can take money and no paid product is decided. See [docs/paid-readiness-review-2026-12-24.md](docs/paid-readiness-review-2026-12-24.md) for the evidence, the ranked list and the three paths.

| Item                              | Value                                                                                                                                                                                                        | Source                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| App                               | AI Chat on My Terms, `app.locallab.mobile`, EAS `barrett/locallab`                                                                                                                                           | `apps/mobile/app.json`                                          |
| Pinned version / build            | **0.1.1 (40)**                                                                                                                                                                                               | `apps/mobile/app.json:6,18`, commit `120359d` (2026-12-02)      |
| Last build with upload proof      | **0.1.0 (34)**, `VALID`, `IN_BETA_TESTING`, 2026-11-14                                                                                                                                                       | `submission/readiness/2026-11-13/apple-testflight-build34.json` |
| App Store Connect draft on record | 0.1.0 with build 34 selected, `PREPARE_FOR_SUBMISSION`                                                                                                                                                       | `submission/readiness/2026-11-13/STATUS.md`                     |
| Builds 33, 35–38                  | No record. `eas.json` uses `autoIncrement`, so 35–38 were probably consumed by local builds.                                                                                                                 | `apps/mobile/eas.json:4,41`                                     |
| Builds 39, 40                     | **No evidence either reached Apple.** `1cd32f1` says "for TestFlight 0.1.1 (39)" (intent only). `120359d` says a production build 0.1.1 (40) finished and that an earlier 233 MB upload failed mid-transfer. | commit messages                                                 |
| Public site `aichat.sosuke.com`   | Did not resolve on 2026-12-23. No deploy tooling in the repo; publish `site/public/`.                                                                                                                        | `site/README.md`                                                |

**Unknown until the owner checks App Store Connect and TestFlight:** which build, if any, exists for 0.1.1. Every release step below attaches to that answer.

## Current work: architecture refactor (started 2026-12-26, branch `arch-refactor`)

Plan: [plans/architecture-refactor.md](plans/architecture-refactor.md). Branch off `main` at `f7291d1`, local, not pushed, not merged. Checks run through `npx -y pnpm@8.15.9 <script>`; Playwright on Chromium (`LOCALLAB_UI_BROWSER=chromium`).

How the UI checks are run on this branch: a static web export of the commit (`expo export --platform web`) served on its own port, so edits made while a walk runs cannot change what is tested. `group-chat-stream` needs the dev harness and runs against `expo start --web` with `EXPO_PUBLIC_DEV_GROUP_HTTP` and `tools/fake-model-server.mjs`. Run the two walks on an otherwise idle machine: the personas walk takes 5.9 of its 6 minutes alone and timed out on 2026-12-28 while a web export and test runs shared the machine.

### Completed

| Step                 | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Commit                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| plan                 | The plan and this record                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `04eea40`                                                                              |
| 0.1                  | Baseline on the unchanged tree: `lint` exit 0; `typecheck` exit 0; `test:mobile` 116 files, 880 pass, 1 todo; `test:release` 10 pass; `test:packages` exit 0. UI specs were not baselined separately on `main`; see "UI checks" below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                      |
| 0.2                  | `tests/ui/solo-chat.spec.ts`: add a server, choose its model, send, read the streamed reply, regenerate, Stop part-way (text kept, "Response stopped", request closed), reload, send again. Runs against its own streaming server inside the spec. Passes on phone and desktop.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `09dfb74`, `1762d24`                                                                   |
| 0.3, 0.5             | `tools/schema-inventory.mts` writes `docs/schema-inventory.md`; `apps/mobile/platform/schema-snapshot.test.mts` pins the full schema (116 tables, 27 named indexes) in `packages/schema/migrations/fixtures/app-schema.snapshot.json`. Found: 98 table statements in 55 files outside the migration package, naming 92 tables; 22 of those tables are also in the migration chain; one in-place table rebuild (`web_research_settings_local`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `ad93b4c`                                                                              |
| 0.4                  | Amended in the plan: no checked-in database file; the upgrade case is built inside the test at step 2.1 and checked against the phone's own `sqlite_master`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `ad93b4c`                                                                              |
| 1.1                  | Chat startup moved from `screen.tsx` to `composition/runtime/create.ts` (`createAppRuntime`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `a559cdd`                                                                              |
| 1.2                  | One runtime for the life of the app (`composition/runtime/shared.ts`, `acquireAppRuntime`); what belongs to one visit of the chat screen is `openChatSelection`. **Behaviour change, intended:** leaving the chat screen stops its reply and speech but no longer disposes the stores, memory extraction queue, attachment intake or generation session; they now live until the app closes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `adb2261`                                                                              |
| 1.3                  | Dropped as written (plan amended): `openMobileDatabase()` is already one shared connection.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | —                                                                                      |
| 1.4                  | The logic of `send` is in plain functions with tests in `composition/chat/session/`: `planContextBudget` (8 tests), `chooseChatConnection` (8), `openChatTarget` with `ensureModel` (9), `planTurnTools` and `turnFileRequest` (8), `wrapProviderForTurn` (4), `followReply` (7), `afterReply` (5). `send` itself is still in the screen (about 680 lines): it reads settings, calls these in order, builds the engine and its attachment resolvers, and sets screen state.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `c459b4a`, `cd4a271`, `7893897`, `7461d8c`, `2bf3cbe`, `cd2da81`, `923c08b`            |
| 1.6                  | Pages beside the chat read a `ChatShell` (`composition/chat/pages/shell.tsx`) instead of props threaded through the screen: Web research, Tools, Memory, Image generation, Import & export, Files, Group chats, Personas, Recent chats, Settings root, Voices, Voice settings, the voice call. The chat menu, header, status lines, composer, thread and the Library / Search / chat Settings container are components under `composition/chat/pages/`, each with an explicit props interface.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `b37bf28` … `636e7f0`, `145756a`, `a017a42`, `c0ea7dc`, `04f70a8`                      |
| 1.5 and 1.8          | The screen's logic is in hooks under `composition/chat/hooks/`: `useChatState` (everything the open chat remembers), `useChatStartup`, `useChatLoading`, `useSend`, `useConversationActions`, `useModeSwitch`, `useBackgrounding`, `useChatLook`. `screen.tsx` is **673 lines** (was 5,974) and only wires them; `composition/chat/screen-shape.test.mts` fails if it reaches 800 lines or builds a store. **What this is and is not:** the hooks and the larger components were cut out mechanically, with their inputs listed exactly as the screen used to provide them, so behaviour is unchanged but several have long input lists (`useSend` 40, `ChatThread` 49) and take the whole chat state object. `useSend` is 905 lines: it now sits beside the tested functions it calls, but is itself tested only through the browser. The transcript is still React state inside `useChatState`, not a store outside React.                                                                              | `35a865a`, `8636653`, `328dee9`, `ebb0a7e`                                             |
| 2.1                  | Migration `0011_adopt_local_tables.sql`: 64 tables and 19 indexes that stores created for themselves, with the statements exactly as the stores wrote them. Proofs in `apps/mobile/platform/schema-snapshot.test.mts`: an install that already made its own tables is left exactly as it was; a new install gets every table from the migrations alone except the eleven left out on purpose (semantic search, which needs FTS5 and is not reachable, and two compatibility probes). The full-schema snapshot did not change. Checked first: every self-made table statement at the commits behind builds 21, 24, 33, 34 and 40 is the same as today's, and the owner's iPhone holds exactly the snapshot's definitions.                                                                                                                                                                                                                                                                                  | `0274035`                                                                              |
| 2.3                  | Migrations run when the database opens (`platform/database-open.ts`), not when the chat first starts. Two guards in the snapshot test: a table statement still in a store must match the database's own, and no new table may be created outside the migration chain. Rule added to `CLAUDE.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `913f065`                                                                              |
| 2.2                  | No file in `apps/mobile` creates a table any more, except the in-place rebuild in `web-research-settings.ts` (kept on purpose: it repairs an older shape that a migration written in plain SQL cannot test for). 36 files converted. Store tests get the tables from `platform/migrated-test-database.mts` or `packages/schema/migrations/test-support.ts`. Left: 15 files under `packages/` and `modules/`, which wait for phase 4 because their own tests run without the app's migrations; semantic search and the two compatibility probes, which migration 0011 does not adopt. `docs/schema-inventory.md` now lists 50 table statements in 19 files (was 98 in 55).                                                                                                                                                                                                                                                                                                                                 | `c5f591d`, `93d6975`, `efa7781`, `098adb0`, `e1e69c8`, `452130f`                       |
| 4.1                  | `vitest` is a root dev dependency and the 18 root scripts call `vitest run <path>` directly (was `pnpm --filter @locallab/models-imports exec vitest run --root ../../.. <path>`). Each rewritten script was run; `pnpm-lock.yaml` changed by three lines (`install --lockfile-only`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `728599c`                                                                              |
| 1.7                  | Each page beside the chat is its own route and back step: `/chat` is the thread, `/chat/<page>` a page, in one stack under `app/chat/_layout.tsx`, whose controller (`composition/chat/screen.tsx`) keeps the chat's state. `/chat` with no `panel` still opens the chat list and the older `/chat?panel=<page>` addresses are sent on. Owner decision 2026-12-27.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `d5ba4d5`                                                                              |
| 3, part              | Archived to `archived/code/`, outside the workspace: the hosted API service with the three packages only it used and its Compose file (`f79939d`); billing and entitlements (`99422bd`). Chat settings lost its "Pro" row, which said core features are free. Kept, with reasons: account, community and support (their sections are visible in Chat settings, backup uses the account token store, and the plan left this family to the owner); the workflow packages (all reached through the recipe ledger; folded into one package instead); watch, widgets and Live Activity (routes `/watch` and `/widgets` exist and the Live Activity preference depends on the widget publisher; needs a small design); sync and pairing (kept by plan). The arena engine and LAN discovery are imported by name (`73740e4`).                                                                                                                                                                                    | `f79939d`, `99422bd`, `73740e4`                                                        |
| 4.2, 4.3             | A real `pnpm install` now links the workspace (the two native packages were backed up first and came through unchanged). `tools/merge-packages.mjs` folds packages from specs in `tools/merges/`: providers (11 into 1), tools (5), workflows (10), groups with arena (4), media (6), models (4), personas with memory (7), remote with sync (10), chat (11), speech (3), ui (5), storage with jobs (4). The workspace has 47 package manifests (was 121); `packages/` has 25 folders holding 28 packages. Not folded: `schema` (the migration authority, named by path in docs and tests), `contracts`, `service-contracts`, `capabilities`, `network-http`, `security-secrets`, `diagnostics`, `automation`, `backup`, `search-semantic`, `testkit`, `speech-system` and the four compatibility probes (the last five carry native modules that link by package). Found on the way: the chat media hooks test had never run because its script's file pattern did not match it; it runs now and passes. | `92a6288`, `f5b67b1`, `4385ea3`, `bf8e8e0`, `658ccde`, `437ca85`, `3af51e9`, `1d34173` |
| 4.2, more            | `@locallab/contracts` takes `service-contracts` and `capabilities`; `@locallab/providers` takes `network-http`; `@locallab/remote` takes `security-secrets` (the merge script gained an append mode). The relay Dockerfile now copies the merged folders (not built here: no Docker run). The workspace has 42 package manifests (was 121). Still their own packages: `schema` (kept apart on purpose), `diagnostics`, `automation`, `backup`, `search-semantic` (the plan names no target for these four), `testkit`, `speech-system` and the four compatibility probes (native modules link by package).                                                                                                                                                                                                                                                                                                                                                                                                | `25f4df6`                                                                              |
| 2.2, rest            | The fifteen stores under `packages/` and `modules/` no longer create tables. Functions that only created tables are gone with their callers (`initializeChatHistory`, `initializeConversationLibrary`, eleven `initialize()` methods, three empty helpers in `apps/mobile`). Package tests take their tables from `packages/schema/migrations/test-support.ts` (`withStoreTables`). `docs/schema-inventory.md` now lists 8 table statements in 4 files: the web research rebuild, semantic search and the two compatibility probes, all left on purpose.                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `d3c1aa4`, `860438e`                                                                   |
| 3, watch and widgets | Archived to `archived/code/watch-widgets/`: the Apple Watch and Widget Settings screens, their stores, the routes `/watch` and `/widgets`, and the widget snapshot contract (`modules/widgets`). Their tables stay in the migration chain. The Live Activity preference stays; `showGenerationActivity` is now an empty function marked TODO, which is what it already did without a native bridge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `860438e`                                                                              |
| 2.4                  | One table, `connections`, for everything that can answer a chat, and `connection_selections` for which one each chat uses (migration `0012_connections.sql`). One class holds the SQL (`apps/mobile/features/connections/store.ts`); the two old class names remain as short views of it, so callers did not change. The four old tables are left as they were and are no longer read. Differences from the plan are listed in the plan under 2.4.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `3c18ec3`                                                                              |
| 2.5                  | Migration `0013_app_prefs.sql` adds `app_prefs(scope, key, value_json)`; `apps/mobile/platform/app-prefs.ts` reads and writes it (2 tests). Rule added to `CLAUDE.md`: a new preference is a key there, not a table. No existing preference was moved. Gate at this commit: `lint` exit 0, `typecheck` exit 0, `test:mobile` 124 files, 936 pass, 1 todo, `test:packages` exit 0, `test:schema` 20 pass, `test:release` 10 pass, `check:embedded` exit 0. The phone build (`3c18ec3`) does not have this migration.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `5467f18`                                                                              |

Spec repairs made on the way, each in its own commit, for failures that predate this branch: the group room model picker now closes itself on a pick (`188298d`); a result notice on a phone lies over the app bar's Back until tapped (`dc539e7`).

### Checks

At `3c18ec3` (one connections table; before it the last package folds, the package stores' tables and the watch and widgets archive):

- `lint` exit 0; `typecheck` exit 0 (all packages); `test:mobile` 123 files, 934 pass, 1 todo (three test files left with the watch and widgets archive; one added for migration 0012); `test:packages` exit 0; `test:schema` 20 pass; `test:release` 10 pass; `check:embedded` exit 0.
- Migration 0012, `apps/mobile/features/connections/migration-0012.test.mts` (4 tests): an install as it was before 0012, with six saved servers and five chat registrations written the way the old stores wrote them, is upgraded; Settings lists the same servers in the same order, the chat gets every registration field for field in the old order, each chat keeps its connection, the four old tables are unchanged, and there are no foreign key violations. A server not yet offered to the chat gets its chat half once; one the user had removed from the chat stays removed. Editing, choosing a model, removing and deleting work afterwards. A row the app would never have written (a flag that is not true or false, a header list that is not a list, a registration with no kind) does not stop the upgrade.
- The full-schema snapshot changed for the first time, by exactly the two new tables and one index of 0012.
- UI, static export of the tree committed as `3c18ec3`: `solo-chat`, `library-connections`, `openrouter-provider`, `chat-menu`, phone and desktop, 17 passed and 1 skipped. These add, edit and delete servers, choose models and send.
- iOS simulator, the install used since 2026-12-25, JavaScript from the working tree through Metro. Before opening it, a saved local server and its chat registration were written into its database as the old app stored them, and one of its two chats was pointed at it. On opening: the ledger shows `0012-connections`; `connections` holds the server (both halves, the unencrypted-HTTP grant kept) and Apple's model; both chats kept their connection. The chat on the saved server answered from that server after the usual once-per-session sharing question; the chat on Apple's model answered. Not looked at in the simulator: Settings > Servers and Models.
- Walks, phone, static export of the same tree, machine otherwise idle: edge check 14 of 14, dead-tap walk 24 of 24 (38 passed, 39.7 min). An earlier run on the export of `d3c1aa4` was stopped after the personas walk hit its 6-minute limit while other work loaded the machine; personas alone then passed in 5.9 min.
- **On the owner's iPhone since 2026-12-28: a signed Release build of `3c18ec3`** (`BUILD SUCCEEDED`, installed with `devicectl` over the build of `53d8ceb`). Not opened by anyone yet; migration 0012 runs on first open. The phone's saved servers were not read beforehand (only table definitions were ever compared), so whether it holds a saved local or cloud server is not known here.

At `1d34173` (routes, archives and package merges done):

- `lint` exit 0; `typecheck` exit 0 (all packages); `test:mobile` 125 files, 936 pass, 1 todo (five billing tests left with the archive); `test:release` 10 pass; `test:packages` exit 0; `check:embedded` exit 0.
- UI, static export of `d5ba4d5` (the routes commit): `solo-chat`, `library-connections`, `openrouter-provider`, `chat-menu`, phone and desktop, 17 passed and 1 skipped (the back-step test is phone only); walks, phone, edge check 14 of 14 and dead-tap walk 24 of 24 (38 passed, 40.1 min).
- UI, static export of HEAD after the package merges: the same four specs, 17 passed and 1 skipped.
- New in `tests/ui/chat-menu.spec.ts`: a page opened from the thread is its own back step (browser Back returns to the thread).
- iOS simulator at `d5ba4d5`: the app opens on the chat list; a chat opens; Back shows the list; the edge swipe returns to the thread; a message is answered. After the provider merge, the iOS development bundle was requested from a freshly started Metro and built (HTTP 200), which is what shows the new package subpaths resolve on iOS.
- After the package merges a Release build for the iPhone compiled and bundled (`BUILD SUCCEEDED`). Not run after the merges: the walks and the simulator.

At `452130f` (phase 1 steps 1.5, 1.6 and 1.8 done; step 2.2 done for `apps/mobile`):

- `lint` exit 0; `typecheck` exit 0 (all packages); `test:mobile` 126 files, 941 pass, 1 todo; `test:release` 10 pass; `test:packages` exit 0.
- UI, static export of `ebb0a7e` (the commit that finished the screen; `452130f` after it only removed two stores' table creation): `solo-chat`, `library-connections`, `openrouter-provider`, `chat-menu`, phone and desktop, 16 of 16; walks, phone, edge check 14 of 14 and dead-tap walk 24 of 24 (38 passed, 39.5 min).
- UI, dev server, phone, at `452130f`: `solo-chat`, `library-connections` (model inventory), dead-tap walk of models, arena and shortcuts. All passed.
- iOS simulator at `ebb0a7e` (existing install, JavaScript through Metro): chat list; chat menu drawer; Library opened from it and Back returned; a chat opened; a reply from Apple's on-device model was stopped part-way and showed "Response stopped"; Home and back left the chat usable.
- Not run: the voice call (cannot open in the browser; not started in the simulator), a message that uses tools, files or web research, the 18 parked specs.

At `636e7f0`:

- `lint` exit 0; `apps/mobile` typecheck exit 0; `test:mobile` 125 files, 936 pass, 1 todo.
- UI, dev server, phone: `solo-chat` and the dead-tap walk of the thread passed after the voice call moved. The voice call itself cannot be opened in the browser (no dictation there), so its move is covered by typecheck only until it is tried on the phone.

At `9102b1e` (everything above except the voice call), static export:

- `solo-chat`, `library-connections`, `openrouter-provider`, `chat-menu`, phone and desktop: 16 of 16.
- Walks, phone: edge check 14 of 14, dead-tap walk 24 of 24 (38 passed, 39.5 min).
- At `636e7f0`: `typecheck` exit 0 (all packages); `test:release` 10 pass; `test:packages` exit 0.
- New spec `tests/ui/chat-menu.spec.ts` pins the chat menu on both layouts (`68a37c4` moved it).

At `1c518ab`, dev server, three tests failed with "resolved to 2 elements" on a result text; at `efa7781` the second `openrouter-provider` test failed the same way on the export. Cause: a result is shown in place and, unless the screen mounted less than two seconds ago, also in the top notice, so whether the text appears once or twice depends on timing. The assertions now accept either (`feee98e`); `library-connections` and `openrouter-provider` then passed 12 of 12 on both the export and the dev server.

At `6d2b521` (before Personas, Recent chats and Settings root moved), static export:

- `solo-chat`, `library-connections`, `openrouter-provider`, phone and desktop: 14 of 14.
- Walks, phone: edge check 14 of 14, dead-tap walk 24 of 24 (38 passed, 39.5 min).

At `1762d24`, static export of `7461d8c`: the same 14 of 14, and walks 38 of 38 (edge check 14, dead-tap walk 24; 39.5 min).

- iOS simulator at `1762d24` ("AI Chat Apple Model Check", iPhone 18 Pro, iOS 27.0, the Debug app already installed, JavaScript from this branch through Metro, driven with `idb`): the app opened on the chat list with its existing chats; an existing chat opened with its history; two messages were answered by Apple's on-device model; the chat was still usable after Home and back; the chat list and reopening the chat worked. Stop mid-reply was not tried there. Not repeated after `1762d24`.
- Correction to earlier results in this session: the first dev server was started with `CI=true`, which turns Metro's file watching off, so `solo-chat` and `group-chat-stream` runs on it between `a559cdd` and `7461d8c` tested a stale bundle and are not evidence. Both were rerun on a freshly started server, and every export run was unaffected.

At the commit that records this (after `098adb0`):

- `lint` exit 0; `typecheck` exit 0 (all packages); `test:mobile` 125 files, 940 pass, 1 todo; `test:release` 10 pass; `test:packages` exit 0; offline, OpenAI smoke and tools fixtures 10 pass.
- `test:packages` first failed in two packages whose tests use an app store on a bare database (`modules/lan-discovery`, `packages/providers/openai-first-run`); both now take the tables from `packages/schema/migrations/test-support.ts`.
- UI, dev server, phone, after the last four stores were converted: `solo-chat`; dead-tap walk of chat-settings, image-generation and tools; edge check in the teal dark theme. All passed. The full walks were not rerun after `efa7781`.

At `efa7781` (phase 2 work):

- `lint` exit 0; `apps/mobile` typecheck exit 0; `test:mobile` 125 files, 940 pass, 1 todo; `test:schema` 21 pass; `test:storage` pass.
- UI, static export: `solo-chat`, `library-connections`, `openrouter-provider`, `chat-menu`, phone and desktop: 14 of 16, then 12 of 12 for the two connection specs after the assertion fix described below. Walks, phone: edge check 14 of 14, dead-tap walk 24 of 24 (38 passed, 39.5 min).
- iOS simulator, the install made on 2026-12-25 and used since: on reload the ledger shows `0011-adopt-local-tables` applied; its two chats are still there; `tools/schema-readback.mjs` shows 132 objects, all identical to the snapshot, missing only the eleven left out on purpose; after the store conversions a message was sent and answered by Apple's on-device model.
- **On the owner's iPhone since 2026-12-27: a signed Release build of `53d8ceb`**, the current commit: migration 0011, the restructured screen, the routes of step 1.7 and the package merges. It replaced the build of `70cb7bb` installed earlier the same day. Nothing has been reported back from the phone yet.

At `7fe204c`:

- iOS simulator (same simulator and method as before, JavaScript from this commit through Metro): chat list; the chat menu drawer opened with its rows; Voices opened from it and Back returned; a chat opened; a long reply from Apple's on-device model was stopped part-way, kept its text, showed "Response stopped", and Send came back.
- **Installed on the owner's iPhone 17 Pro Max:** a signed Release build of `7fe204c` (clean tree, `xcodebuild … -configuration Release DEVELOPMENT_TEAM=KQJWD7GN74`, `devicectl device install app`), over the existing 0.1.1 (40). The first build attempt failed only because the regenerated Xcode project has no development team set. **Nothing has been tried in it yet;** the list under "Owner" is what to try.

### Not checked

- **Other work is going on in this checkout at the same time.** `06dc047` (starter persona prompts) was committed on this branch on 2026-12-28 by another session, and five files under `apps/mobile/features/chat-settings` and `composition/chat/panels.tsx` were being edited while step 2.5 was checked. None of that is part of the refactor, none of it was staged here, and the refactor's UI results above are for `3c18ec3`, before it.
- **Nothing on this branch has been used on a phone.** The build is installed (above) and waits for the owner. Step 1.2 changes what is kept alive when the chat screen goes away; the simulator covers leaving and returning, but App Lock on resume, a reply continuing in the background, voice chat and a photo need the phone.
- The UI specs were not run on `main` before the branch, so "unchanged" for the walks rests on the 2026-12-26 results recorded below (edge check 14 of 14, dead-tap walk 23 of 24 with Library passing alone).
- The 18 parked specs listed under "Open decision" below were not run.

### Found, not fixed

- An error notice on a phone covers the app bar, including Back, until it is tapped away.
- `docs/schema-inventory.md` shows 22 tables defined twice, once in a migration and once in the package that uses them. **Compared 2026-12-27:** 18 are identical and 4 (`group_rooms`, `group_room_settings`, `group_rounds`, `group_room_conversations`) differ only by a space inside `strftime(…)`. Nothing to repair.

- "The reply is saved, but memory extraction failed. You can add a fact in Memory." appears after some replies from Apple's on-device model in the simulator. First seen after going Home and back, and reproduced the same way with the original `screen.tsx` from `f7291d1`, so it predates this branch; on 2026-12-27 it also appeared twice in a row with the app left open and then not on the next reply, so it is intermittent and not tied to leaving the app. Not investigated.

### Phase 2 preparation (no schema change made)

- `tools/schema-readback.mjs` compares a real install's `sqlite_master` with the snapshot (table definitions only; no rows are read).
- Run against the iOS simulator install made on 2026-12-25: 126 objects, every one identical to the snapshot, none that the snapshot lacks; 17 snapshot objects are simply not created there yet (semantic search, connection probes, watch settings, LM Studio integrations, image jobs, iOS downloads). So the inventory tool is not missing tables that the real app creates.
- Run against the owner's iPhone 17 Pro Max on 2026-12-27 (database copied with `devicectl`, compared, and the copy deleted; the write-ahead file could not be copied, so tables created since the last checkpoint would not show): 126 objects, every one identical to the snapshot, none that the snapshot lacks. No older table shapes on the phone, so step 2.1 needs no repair for this install.

### Next item

Owner decisions, 2026-12-27: (1) each settings area becomes its own page on the phone; (2) phase 3 follows the plan's recommendations; (3) install the current build on the phone; (4) run a real `pnpm install` and start phase 4. All four were acted on.

What is left:

1. **Owner check for step 2.4** (the plan makes it a condition): see "Owner" below.
2. **The migration (`0014`)** that drops the four old connection tables. By the plan it follows one released build, so it is not written.
3. **Phase 3**, one family still in the workspace: account, community and support. Their sections are visible in Chat settings and backup uses the account token store, so removing them changes what the user sees; the owner has not said whether they should go.
4. **Phase 4**: nothing the plan names is left except `testkit` taking the compatibility probes, which carry native modules that link by package. `schema` stays its own package on purpose.
5. By hand, not a plan step: narrow the long input lists of the generated hooks and components, and split `useSend`.

Gaps in the net for this work: no browser test sends a message that uses tools, files or web research, so `wrapProviderForTurn` and the tool list are covered by unit tests and typecheck only; `personas-starter-avatars.spec.ts` and `group-setup-spacing.spec.ts` stop at their first step (the old first screen) and were left parked.

### Owner

- **The phone's database can now be opened only by builds from this branch.** The migration runner refuses a database that has migrations the app does not know. The phone has had migration 0011 since the build of `53d8ceb`, and has 0012 once the build of `3c18ec3` is opened. A build from `main` (ten migrations) would stop at "Unknown or mismatched applied migration 11". Nothing is lost, but going back means deleting the app or merging this branch first.
- **Step 2.4 check, required by the plan.** With the build of `3c18ec3` installed over the existing app: (1) Settings > Servers shows the same servers as before; (2) a chat that used a local server still answers without anything being entered again; (3) a chat that used a cloud provider with a real key still answers without the key being entered again; (4) Models still shows the chosen model for each. If the phone has no saved local or cloud server yet, this check has nothing to compare and should be made on a device that does.
- Before step 1.7: routes or in-screen panels on the phone (plan, decision 1).
- The branch build is on the phone. Please try, and say what happened for each: (1) open the app: your chats are there; (2) send a message to an on-device model and press Stop part-way; (3) send another, leave the app mid-reply, come back; (4) with App Lock on, leave and return; (5) voice chat: start a call, say something, hear the reply, end it (the call screen moved in `636e7f0` and could not be tried in the browser); (6) send a photo; (7) open the chat menu, Settings, Personas and Voices from it.

## Current work: review follow-ups

Branch `review-followups`, off `main` at `3977e49`. Plan order is fixed; one commit per item. Nothing is pushed or merged unless asked.

Tooling on this Mac: `pnpm` and `corepack` are not on PATH (Node v26.13.0). Checks run through the root `node_modules/.bin` binaries with the same arguments as the `package.json` scripts; each entry below says exactly what ran. `npx -y pnpm@8.15.9 <command>` does work here and is used where pnpm itself is needed (lockfile updates).

### Completed

One entry per item, oldest first. "Gap" is what the item leaves open.

#### 0

- **What:** One current status record; stale records retired
- **Files:** `STATUS.md`, `handoff.md`, `STATUS-2026-11-03.md`, `README.md`, `plans/status/README.md`, `CLAUDE.md`
- **Checks run:** `git diff --stat` (docs only)
- **Commit:** `7d2d5c9`
- **Gap:** —

#### 1

- **What:** No private LAN address by default. "This PC" preset exists only when `EXPO_PUBLIC_STRATA_THIS_PC_URL` is set (preview profile sets it; store builds reject it). Store guard now also rejects `EXPO_PUBLIC_DEV_*`.
- **Files:** `apps/mobile/composition/chat/provider-setup.tsx`, `provider-setup-helpers.ts`, `provider-setup-helpers.test.mts`, `apps/mobile/app.config.js`, `apps/mobile/eas.json`, `apps/mobile/.env.example`, `tests/release/store-config.test.cjs`, `tests/ui/openrouter-provider.spec.ts`, `docs/phone-models-and-voices.md`, `docs/iphone-local-debugging.md`
- **Checks run:** `vitest run apps/mobile/composition`: 43 files, 348 pass. `node --test tests/release/*.test.cjs`: 6 pass. `tsc --noEmit` in `apps/mobile`: exit 0. `git grep 192.168.1.213`: only test fixtures and the `eas.json` preview profile.
- **Commit:** `d35f997`
- **Gap:** `tests/ui/openrouter-provider.spec.ts` was edited but not run (Playwright needs Chrome and Expo).

#### 2

- **What:** Apple Watch and Widget Settings are no longer listed in Settings (no native code behind them). Routes and their tests stay.
- **Files:** `apps/mobile/features/connections/settings-root.ts`, `connections-screen.test.mts`
- **Checks run:** `vitest run apps/mobile/features/connections apps/mobile/features/watch apps/mobile/features/widgets-ios apps/mobile/platform`: 13 files, 54 pass. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `81ce887`
- **Gap:** The Advanced "Live Activity" switch still saves a preference that nothing acts on (no ActivityKit bridge); not in scope of this item.

#### 3a

- **What:** "Save memory on local models" switch removed from group setup (every seat shares one model, so it had nothing to act on).
- **Files:** `apps/mobile/features/group-setup/talk.ts`, `screen.tsx`, `group-setup.test.mts`
- **Checks run:** `vitest run apps/mobile/features/group-chat apps/mobile/features/group-setup apps/mobile/features/group-bench` (= `test:group-features`): 3 files, 23 pass. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `a56dab2`
- **Gap:** —

#### 3b

- **What:** Only "Take turns" is offered as a talk card; the two mention cards saved as take-turns and are gone. Info text no longer claims a model per person.
- **Files:** `apps/mobile/features/group-setup/talk.ts`, `group-setup.test.mts`
- **Checks run:** `test:group-features` equivalent: 3 files, 23 pass. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `bd52757`
- **Gap:** The seat editor still lets you pick a model per seat, which the runtime ignores (shared model).

#### 3c

- **What:** "Reply to you only" now hides other seats' replies from every round; a seat keeps the user rows and its own earlier replies.
- **Files:** `apps/mobile/composition/chat/group-driver.ts`, `group-driver.test.mts`
- **Checks run:** `vitest run apps/mobile/composition` (= `test:chat-composition`): 43 files, 349 pass. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `d5c387d`
- **Gap:** Not checked on a device with a real model.

#### 3d

- **What:** Schema migration 0010 adds `group_room_prefs(room_id, reply_timing)` as a side table; no backfill (absent row = sequential).
- **Files:** `packages/schema/extensions/0010_group_reply_timing.sql`, `group-reply-timing-register.ts`, `packages/schema/migrations/full.ts`, `embedded-data.generated.ts` (regenerated), schema tests, `packages/storage/sqlite/extensions/test/extensions.test.ts`
- **Checks run:** `tsx --test migrations/test/*.test.ts` in `packages/schema` (= `test:schema`): 21 pass. `generate-embedded.ts --check`: exit 0. Storage tests (= `test:storage`): 2 + 3 + 3 pass. `vitest run apps/mobile`: 104 files, 768 pass, 1 todo. `tsc --noEmit` in `packages/schema`: exit 0.
- **Commit:** `29d4621`
- **Gap:** Nothing reads the table until 3e.

#### 3e

- **What:** `replyTiming` ("sequential" / "together") on room settings: saved in `group_room_prefs`, read from old rooms and round snapshots as sequential, carried in archives. Setup now has a "Show replies as they are written" switch (what the old "Reply at the same time" switch actually did), and offers "Reply at the same time" only when the shared model is not on-device.
- **Files:** `packages/groups/config/src/index.ts` + test, `packages/archives/src/index.ts`, `apps/mobile/composition/chat/archives/{index.ts,group-archive.ts,group-archive.test.mts,archive.test.mts}`, `apps/mobile/composition/chat/conversation-lifecycle.ts`, `apps/mobile/features/group-setup/{talk.ts,screen.tsx,group-setup.test.mts}`, `group-driver.test.mts` fixture
- **Checks run:** `tsx --test` in `packages/groups/{config,parallel,turns}` (= `test:groups`): 11 + 7 + 22 pass. `vitest run apps/mobile`: 105 files, 772 pass, 1 todo. `tsc --noEmit` in `apps/mobile`, `packages/archives`, `packages/groups/*`: exit 0.
- **Commit:** `04b8c2d`
- **Gap:** "together" is saved but the driver still runs seats one at a time until 3h. The shared-model dropdown still labels its empty option "each seat uses its own", which the runtime does not do.

#### 3f

- **What:** Room runtime takes a reply capacity: 1 for an on-device shared model, one per seat (max 4) otherwise. No behaviour change yet.
- **Files:** `apps/mobile/composition/chat/group-runtime.ts`, `group-runtime.test.mts`, `group-chat-route.tsx`
- **Checks run:** `vitest run apps/mobile/composition`: 44 files, 353 pass. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `1a382ef`
- **Gap:** —

#### 3g

- **What:** Driver keeps a set of stop handles so Stop can cancel more than one run. Sequential behaviour unchanged.
- **Files:** `apps/mobile/composition/chat/group-driver.ts`, `group-driver.test.mts`
- **Checks run:** `vitest run apps/mobile/composition`: 44 files, 354 pass (existing cancellation tests included). `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `188e3b4`
- **Gap:** —

#### 3h

- **What:** Driver runs a round's seats together when the room is set to "together", more than one seat answers, and the runtime has more than one slot. Runs begin and replies publish in frozen order; one failure does not stop the others; Stop interrupts every in-flight seat; Ask and one-slot rooms take turns as before.
- **Files:** `apps/mobile/composition/chat/group-driver.ts`, `group-driver.test.mts`
- **Checks run:** `vitest run apps/mobile/composition`: 44 files, 363 pass (9 new driver tests: peak concurrency, reverse completion order, failure, Stop with all in flight, Stop after one finished, Stop with a seat waiting for a slot, one-slot fallback, Ask, topic interest). `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `e8e5342`
- **Gap:** The room screen still shows one live bubble (3i). Not run against a real model or the dev harness.

#### 3i

- **What:** Room screen shows every seat that is writing (list, not one); Stop keeps each cut-off seat's text marked interrupted; the caption says "Everyone replies at the same time" only when the model can. Route status/stop handling moved into pure, tested helpers.
- **Files:** `apps/mobile/features/group-chat/live.ts` (new), `live.test.mts` (new), `screen.tsx`, `apps/mobile/composition/chat/group-chat-route.tsx`
- **Checks run:** `vitest run apps/mobile`: 106 files, 794 pass, 1 todo. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `8733415`
- **Gap:** The screen itself is not rendered in any test (no component harness in the repo); not viewed in the web preview or on a device.

#### 3j / 10

- **What:** Room transcript projection moved to a pure, tested module. `tests/ui/group-chat-stream.spec.ts` repaired for the current setup panel and extended with a second room that replies at the same time.
- **Files:** `apps/mobile/composition/chat/group-transcript.ts` (new) + test, `group-chat-route.tsx`, `tests/ui/group-chat-stream.spec.ts`
- **Checks run:** `vitest run apps/mobile`: 107 files, 800 pass, 1 todo. `tsc --noEmit` in `apps/mobile`: exit 0. **Playwright, phone project, run twice against `expo start --web` with `EXPO_PUBLIC_DEV_GROUP_HTTP` and `tools/fake-model-server.mjs`: 1 passed** — both rooms stream both seats; the second shows "Everyone replies at the same time."
- **Commit:** `5b44762`
- **Gap:** Corrected on the final tree: see "UI suite" under "Needs an owner decision". The earlier note here blamed a lost page on an unknown cause; the cause is this Mac's managed Google Chrome, which turns remote debugging off about five seconds after launch.

#### 4

- **What:** **No code change, by owner decision (2026-12-23).** The Search pill already tells the truth: it follows the Web research mode, which is what chat uses to search (`composition/chat/screen.tsx:1610-1645`, `:2153-2165`). The Tools page "Web search" switch and SearXNG URL are read only by Shortcuts (`features/shortcuts/runtime.ts:172-180`). Wiring them into chat would turn search off by default for existing users.
- **Files:** `STATUS.md`
- **Checks run:** Read of the pill derivation, the send path and both settings stores.
- **Commit:** `d9e86ae`
- **Gap:** Open decision: which control should govern chat search — Web research mode (today) or the Tools page switch (`plans/lm-mini-screenshot-gap/11-data-tools-platform.md:35`). Until then the Tools page "Web search" switch has no effect in chat.

#### 5

- **What:** Settings remembers the Advanced toggle, "Show runtime info" and "Semantic search"; the image settings form remembers backend, URL, prompt style, templates, parameters and workflow.
- **Files:** `apps/mobile/features/connections/{advanced-prefs.ts,advanced-prefs.test.mts,screen.tsx}`, `apps/mobile/features/media/{image-form-store.ts,image-form-store.test.mts,screen.tsx}`, `apps/mobile/composition/media/providers.ts`, `apps/mobile/composition/chat/screen.tsx`
- **Checks run:** `vitest run apps/mobile`: 109 files, 808 pass, 1 todo. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `4e0fd74`
- **Gap:** "Show runtime info" and "Semantic search" are now remembered but still have no runtime effect: nothing outside the settings list reads them. The screens were not opened in the preview.

#### 6

- **What:** A completed on-device reply now writes a timing sample (first-token time, tokens per second), so the Analytics chart fills from real use. Stopped, failed or uncounted replies write nothing.
- **Files:** `apps/mobile/features/data/{reply-timing.ts,reply-timing.test.mts}`, `apps/mobile/composition/chat/screen.tsx`, `package.json` (`test:data`)
- **Checks run:** `vitest run apps/mobile/features/data` (= new `test:data`): 2 files pass. `vitest run apps/mobile`: 110 files, 814 pass, 1 todo. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `80c4065`
- **Gap:** The send-path wiring is covered by typecheck only; a real on-device reply filling the chart needs a device. Remote-model replies are not recorded (the table is on-device only).

#### 7

- **What:** **Not done — stopped before any code change.** Real image resampling could not be built to a verified state from this machine.
- **Files:** `STATUS.md`
- **Checks run:** Read of `packages/attachments/src/index.ts:334-470` and the caller at `apps/mobile/composition/chat/screen.tsx:2405-2432`. `npx -y pnpm@8.15.9 --version` works (8.15.9), so the dependency could be added; Expo 57.0.30 pairs with `expo-image-manipulator ~57.0.21`.
- **Commit:** `1720f19`
- **Gap:** Resolved by owner decision: see "TODO: image resampling" below and item 7b.

#### 8

- **What:** Offline GGUF smoke test asserts the full event sequence, including the load and prompt progress events the port has emitted since `4517205`.
- **Files:** `tests/smoke/iphone-offline/managed-gguf-fixture.test.mts`
- **Checks run:** `vitest run tests/smoke/iphone-offline` (= `test:iphone-offline`): all files pass (was 1 failing).
- **Commit:** `080ac66`
- **Gap:** —

#### 9

- **What:** Code highlighting is a pure, tested tokenizer. `#` is a comment only where the language uses it (so `#include`, `#fff`, `#private` are left alone), `//` is not a comment in `#` languages or right after a colon (URLs), and a URL scheme is not coloured as a property. Unlabelled code blocks behave as before.
- **Files:** `apps/mobile/features/transcript/rich/{highlight.ts,highlight.test.mts,renderer.tsx}`
- **Checks run:** `vitest run apps/mobile/features/transcript` (covers `test:transcript-rich` and `test:transcript`): 3 files, 29 pass. `vitest run apps/mobile`: 111 files, 825 pass, 1 todo. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `986eedc`
- **Gap:** Still no block comments (`/* */`, `"""`) or SQL `--`; `True`/`False` colour as types. Rendered colours were not looked at in the preview.

#### 11

- **What:** `@locallab/groups-parallel` declares `@locallab/groups-config` as a dev dependency and its test imports it by name instead of reaching into a sibling folder.
- **Files:** `packages/groups/parallel/{package.json,test/parallel.test.ts}`, `pnpm-lock.yaml` (3 lines)
- **Checks run:** Lockfile updated with `npx -y pnpm@8.15.9 install --lockfile-only`. `tsx --test test/*.test.ts` in `packages/groups/parallel`: 7 pass. `tsc --noEmit`: exit 0.
- **Commit:** `b5eed70`
- **Gap:** The workspace link in `packages/groups/parallel/node_modules/@locallab/` was created by hand on this Mac (same target pnpm would create); a normal `pnpm install` makes it elsewhere.

#### 12

- **What:** Whole repo formatted once with prettier 3.6.2 (332 files, reflow only). `.claude/` and `submission/` added to `.prettierignore` so Apple readbacks and screenshot manifests stay as recorded. `.git-blame-ignore-revs` lists the formatting commit.
- **Files:** 332 files in `4309cc2`; then `.git-blame-ignore-revs`, `.prettierignore`
- **Checks run:** `prettier --check .`: all files pass (was 338 failing). After formatting: every package `test` script, 110 of 114 pass; `vitest` over `apps/mobile`, `tools`, `tests/smoke/iphone-*`: 935 pass, 1 todo; `node --test tests/release` 6 pass, `tests/local-preview` 4 pass; `check:embedded` exit 0; every package `typecheck` script, 94 of 100 pass.
- **Commit:** `4309cc2` (format) and `54719c4` (blame-ignore file, this record)
- **Gap:** The 4 test and 6 typecheck failures are not from formatting; see item 13.

#### 13

- **What:** CI now runs formatting, a typecheck of every workspace package (116, was 59), the whole mobile fixture suite, the offline and OpenAI smoke fixtures, the tools tests, the store-configuration tests and every package's own tests (115). To get there: four packages declared workspace dependencies they imported without declaring (`65ace15`); the relay's `ws` type declaration is referenced from its entry file (`b5d8f7c`); fifteen packages gained a `typecheck` script; `services/api` gained a tsconfig, `typecheck` and `test` scripts and declared five workspace packages it imported.
- **Files:** `.github/workflows/initial-checks.yml`, `package.json` (`typecheck` is now `pnpm -r run typecheck`; new `test:mobile`, `test:release`, `test:packages`), `services/api/{package.json,tsconfig.json}`, 15 package manifests, `pnpm-lock.yaml`, `CLAUDE.md`
- **Checks run:** Run as written through `npx -y pnpm@8.15.9`: `typecheck` exit 0 (116 packages), `test:packages` exit 0 (115 packages), `lint` exit 0, `test:mobile` exit 0 (111 files, 825 pass, 1 todo), `test:release` exit 0 (10 pass). `vitest` over `tests/smoke/iphone-openai` and `iphone-offline`: 3 files, 6 pass; `tools/fake-model-server.test.mts` and `tools/avatar-goldens`: 4 pass. Workflow parses as YAML with 27 steps.
- **Commit:** `f727c53`
- **Gap:** The workflow has not run on GitHub: nothing is pushed. First run on Linux may surface platform differences these macOS runs cannot. Local workspace links for the newly declared dependencies were made by hand on this Mac. Playwright, desktop UI, Rust and live-model lanes stay out of CI.

#### 14

- **What:** Build 34 has a record, written from the November readiness files and marked as written after the fact; `docs/builds/README.md` indexes every build number and says which have no record and why.
- **Files:** `docs/builds/ios-production-34.md`, `docs/builds/README.md`
- **Checks run:** Each statement checked against `submission/readiness/2026-11-13/{apple-testflight-build34.json,apple-selected-build34.json,STATUS.md}` and `git log` for the build-number commits. Nothing re-read from Apple.
- **Commit:** `cdf0be4`
- **Gap:** No record for 0.1.1 (40): that needs the App Store Connect readback (owner item 16).

#### 15

- **What:** The two NInfer patches moved from `patches/` to `docs/external-patches/ninfer/` with a README saying what they are; `patches/` now holds only the two pnpm patches wired in `package.json`.
- **Files:** `docs/external-patches/ninfer/{context-metadata.patch,workspace-tool-parser.patch,README.md}` (moved and new), `docs/troubleshooting.md`, `docs/chat-workspace-files.md`
- **Checks run:** `git mv` (history kept); both doc links updated; `pnpm.patchedDependencies` still points at the two remaining files; no other non-archived file references the old paths.
- **Commit:** `eb9b260`
- **Gap:** `@siteed/sherpa-onnx.rn` stays pinned to a beta (`1.3.2-beta.0`) with a patch. `archived/` still mentions the old patch paths.

#### 7b

- **What:** Owner decision: the photo note is honest and resampling is a TODO. A photo over the batch is flagged as sent at full size; the setting is relabelled "Flag images over the physical batch" with matching help; no shrunken token count is invented.
- **Files:** `packages/attachments/src/index.ts` + test, `packages/parameters/src/index.ts`, `apps/mobile/composition/chat/screen.tsx`
- **Checks run:** Through `npx -y pnpm@8.15.9`: attachments tests 6 pass, parameters tests 9 pass, typecheck of attachments, parameters and mobile exit 0, `test:mobile` 111 files 825 pass 1 todo, `test:chat-settings` 14 pass, `lint` exit 0.
- **Commit:** `1eb2ab6`
- **Gap:** Real resampling is still to build; see "TODO: image resampling". The note was not looked at in the preview or on a device.

#### 16a (decision 3)

- **What:** Chat web search stays on Web research mode. **Correction to item 4 above:** the Tools page "Web Search" switch is not Shortcuts-only. It decides whether the model may call the `web_search` tool itself in Automatic web research (`toolPolicy.tools[tool.name]` at `composition/chat/screen.tsx:2253-2257`), so it was kept, not removed. Its copy was wrong and is fixed: off no longer says "disabled for all chats" (the Search button still works), on no longer says it uses only SearXNG, and the SearXNG line says it applies to Shortcuts searches.
- **Files:** `apps/mobile/features/tool-settings/{tool-calling.ts,tool-calling.test.mts}`
- **Checks run:** `vitest run apps/mobile/features/tool-settings`: 4 files, 32 pass.
- **Commit:** `079a453`
- **Gap:** Two search settings still exist side by side (Web research provider for chat, Tools-page SearXNG for Shortcuts); only the wording changed.

#### 16b (decision 4)

- **What:** Dead controls. Hidden: "Show Runtime Info", "Embedding Model" and "Enable Semantic Search" (nothing reads the first; no embedding model can be chosen, so the switch could never turn on). Relabelled: the empty shared-model option is "No shared model". **Kept, with corrections to earlier notes:** the Live Activity switch does have an effect, since it lets a reply start or continue while the app is not active (`ForegroundRunAdmission` at `composition/chat/screen.tsx:753-758`); only the lock-screen drawing is missing. The per-seat provider and model pickers are kept because saving validates each seat's binding and hiding them would leave a broken seat with no way to fix it; the seat editor now says the room's shared model answers for everyone and the seat's own model is not used yet.
- **Files:** `apps/mobile/features/connections/{settings-root.ts,connections-screen.test.mts}`, `apps/mobile/features/group-setup/{talk.ts,screen.tsx,group-setup.test.mts}`, `tests/ui/group-setup-spacing.spec.ts`
- **Checks run:** `vitest run apps/mobile`: 111 files, 825 pass, 1 todo. `tsc --noEmit` in `apps/mobile`: exit 0.
- **Commit:** `cbb5cf1`
- **Gap:** "Add a direct model" in group setup still adds a seat named after a model that the room will not use. The remembered "Show runtime info" and "Semantic search" values stay stored but unreachable.

#### 16c (decision 5)

- **What:** UI suite: browser option, `main` baseline of two specs, and a shared first-screen helper used by ten specs. The suite is still mostly failing; see decision 5 for numbers and what repair needs.
- **Files:** `tests/ui/first-run.ts` (new), ten `tests/ui/*.spec.ts`, `tests/ui/playwright.config.ts`, `tests/ui/group-setup-spacing.spec.ts`
- **Checks run:** Playwright on Chromium via `LOCALLAB_UI_BROWSER=chromium`: phone 4 passed / 60 failed / 8 skipped (25.8 min); desktop 11 passed / 53 failed / 8 skipped (29.9 min). On `main`, phone, the two connection specs: 7 failed. `prettier --check tests/ui`: clean.
- **Commit:** `fc56f6f`
- **Gap:** The helper did not reduce the failure count on phone. Desktop not baselined on `main`.

### Next item

None in code. Open: owner items 16–20; the UI suite repair (decision 5); image resampling (TODO); and whether to keep the widened CI workflow (decision 1: it does run, on every push to `main`).

### Remaining, in order

Nothing in code. Items 0–15 are done, except 4 (no change, by decision) and 7 (blocked).

### Needs an owner decision

1. **CI workflow.** The branch is pushed and the widened workflow has had its first Linux runs: the first failed in `@locallab/testkit` (a stream-cancellation test timed out while four packages' tests ran at once), `test:packages` now runs one package at a time (`29fc0f5`), and the next run was green in about five and a half minutes. Still open: the owner said to drop CI on the belief that it does nothing, but "Initial fixture checks" runs on every push, to any branch. Nothing was removed. Choose: keep the widened workflow (recommended), revert to the old one, or delete it.
2. **Image resampling (item 7): decided.** Honest note now, resampling as a TODO. See 7b and below.
3. **Chat web search control: decided.** Web research mode stays in charge of chat search; the Tools page switch is kept and its wording corrected. See 16a.
4. **Controls that did nothing: decided.** Three Advanced rows hidden, one option relabelled, two controls kept because they turned out to do something or to be needed. See 16b.
5. **UI suite (Playwright): still mostly failing; repair is a per-spec job.** Updated 2026-12-23 after the owner asked for the recommended steps.
   - **Browser:** `LOCALLAB_UI_BROWSER=chromium` makes `tests/ui/playwright.config.ts` use Playwright's own Chromium. Needed on this Mac, where managed Google Chrome logs "DevTools remote debugging is disallowed by the system admin" about five seconds after launch and ends the session.
   - **Baseline on `main`:** `openrouter-provider.spec.ts` and `library-connections.spec.ts`, phone project: 7 of 7 fail on `main`, waiting for the same heading as on this branch. Those failures predate this branch.
   - **Shared first step:** `tests/ui/first-run.ts` (`expectChatOpen`) replaces the copy-pasted wait for an "AI Chat" / "Offline chat" heading in ten specs. That heading is gone: the first screen is the chat list, whose header heading is deliberately empty (`composition/chat/screen.tsx:3398-3402`), and a phone has to open a chat from the list.
   - **Result, both runs against `expo start --web` in dev mode with the group harness:** phone **4 passed, 60 failed, 8 skipped**; desktop **11 passed, 53 failed, 8 skipped**. The helper moved the ten specs past the first screen but did not reduce the phone failures: they now stop at the next step, looking for navigation the rewritten layout reaches differently ("Open chat menu", "Providers" / "Connections", "Add provider", "Archives", "Choose chat connection", the `chat-transcript-scroll` test id). Those labels still exist in the app on both `main` and this branch; the path to them changed.
   - **Not established:** the desktop project was not baselined on `main`, so it is not proven that none of its 53 failures comes from this branch. The connection editor changed in item 1 is the place to check first.
   - **What a real repair needs:** each of the roughly 30 failing specs re-walked against the current layout. `group-chat-stream.spec.ts` is the one spec repaired that way, and it passes on both projects.

### TODO: image resampling (item 7)

Owner decision, 2026-12-23: make the note honest now, build resampling later.

Done: with the setting on, a photo over the 512-token batch shows "This photo is larger than the model's 512-token batch. It was sent at full size; shrinking photos is not built yet." The setting is labelled "Flag images over the physical batch" and its help says the same. The app no longer claims a shrink or attaches a made-up smaller token count (`fitPhotoToPhysicalBatch` in `packages/attachments/src/index.ts`, marked `TODO(image-resampling)`).

Still to build, in one piece and with a device check:

- a native image module (`expo-image-manipulator ~57.0.21` pairs with Expo 57.0.30), so a lockfile change and new pods in the next iOS build;
- an implementation of `ImageCompressionPort`, whose contract requires orientation, colour profile and capture time to be preserved (`compressAndResend` throws otherwise), where the manipulator drops EXIF by default;
- swapping the resampled copy into the message being sent, through the attachment store;
- a check on a physical iPhone, because a mistake here breaks sending photos.

### Owner items (cannot be done from this machine)

16. Read back App Store Connect / TestFlight for 0.1.1 (builds 39, 40). Record in this file and `docs/builds/ios-production-40.md`.
17. Cut a new build from this branch once it is merged, then run the 12-row acceptance sheet in `submission/APPLE-HANDOFF.md` on a physical iPhone, including airplane-mode chat and a resampled photo.
18. Retake the 18 store screenshots on that build (the uploaded set is build 34, before the home, thread, persona and Charcoal changes). Finalise reviewer notes. Reassess the encryption answer for the new artifact.
19. Publish `site/public/` and point DNS for `aichat.sosuke.com`; check the in-app privacy and support links against it.
20. T179 device proof (below).

## UI refinement pass (2026-12-23, branch `ui-refinement`)

The review follow-ups above were fast-forwarded into `main` and pushed (`2a202bf`). This pass is on `ui-refinement`, local, not pushed and not merged.

Method: web preview at 390x844 on Playwright's Chromium, screenshots before and after, styles, layout, copy and accessibility props only. Nothing here has been seen on a phone.

| Commit    | Screen                                            | Change                                                                                                                                          |
| --------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `30459af` | Chat header, thread menu, title card, context bar | Colours follow the theme in dark mode (header, menu and empty context track were white); 44pt targets for Back, "…", Preview, Rename            |
| `fc07dff` | Chat list                                         | "Groups" no longer cut off; selected Recent/Archived filter is visible; Personas handle has a chevron; 44pt targets; centred empty state        |
| `996cb74` | Message tools sheet                               | Pills wrap inside the sheet; pills with no action are `disabled` (the one prop change in the pass)                                              |
| `ca7874a` | Settings root                                     | Rows are single left-aligned 44pt targets with a chevron or external-link mark; quieter section labels                                          |
| `578a221` | Add Server, connection editor                     | Providers are single rows; "Custom header value" label no longer cut off                                                                        |
| `e361661` | Group setup                                       | Model picker on its own line; invited people marked and listed under "In this chat (n)"; heading above the order buttons; closing note reworded |
| `90e88cd` | Group chat composer                               | Send is the filled button                                                                                                                       |
| `ec54eb5` | Transcript                                        | Time under your own message is right-aligned (not re-screenshotted)                                                                             |
| `afb2def` | Voice settings                                    | Switch descriptions wrap instead of being cut off                                                                                               |
| `6153da0` | Image generation panel                            | Padding and gaps on its four surfaces                                                                                                           |
| `3383704` | Data screen                                       | "Back to settings" looks like a link                                                                                                            |

Checks, run through `npx -y pnpm@8.15.9`: `lint` exit 0; `apps/mobile` typecheck exit 0; `test:mobile` exit 0 (111 files, 825 pass, 1 todo). `group-chat-stream.spec.ts`, phone, Chromium: 1 passed. No other UI spec was run.

Found, not fixed (behaviour or navigation, outside the pass):

1. **A server saved in Settings did not make the chat usable. Fixed, `cd698d4`.** Cause: a saved `http://` server is registered with `cleartextAuthorized: false` (`composition/chat/connection-catalog.ts:49`), and the only switch that allowed HTTP was in the unmounted `provider-setup.tsx`, so `providers.ts` refused every request, no model could be listed or chosen, and Send stayed disabled. Not web-only, not cured by a reload. Fix: Models shows that the selected server is unencrypted and offers "Allow unencrypted HTTP", recorded for that address and dropped when the address changes (`features/models/local-http.ts` + test, `app/models.tsx`, `features/models/screen.tsx`). Saving a server still does not grant it (invariant pinned in `connection-catalog-queue.test.mts:166`). Browser check: JAN AI kind at the fake server, add → check → Models → Allow → Use in chat → send → reply, also after reload. Gaps: LM Studio kind's first turn 404s against the fake server only because the fake has no `/api/v1/chat`; real LM Studio, iOS Local Network prompt and App Transport Security need the phone; Ollama, oMLX, Unsloth and USB kinds not driven; with several servers saved, Models may open on a different server than the checked one (not tested).
   - **Confirmed by running it: cloud rows (OpenAI, Anthropic, Gemini, OpenRouter and others) cannot answer in chat.** An OpenRouter row with a working key (the key answers by direct curl, free model, HTTP 200) saved from Settings: Test fails, Models lists nothing, Send stays disabled, no chat request leaves the app. Missing: no kind mapping (`features/connections/index.ts:15-39`, so `connection-catalog.ts:22` skips them); no API-key writer (the editor saves only `headerRefs`, `features/connections/screen.tsx:333-340`, while every cloud adapter needs `credentialRef`, `composition/chat/providers.ts:246-252`); Settings stores an origin where the adapters need full endpoints (`providers.ts:560-561`); Test always probes `/v1/models` (`index.ts:456`, wrong for OpenRouter); Models inventory throws for non-local kinds (`features/models/connections.ts:16-20`). The form that did all this, `ProviderSetupPanel`, is unmounted. **Made honest for now, `1241ae3`:** Add Server no longer offers the eight cloud providers as tappable and says they cannot answer in this version; a checked cloud row shows "Action Required". Wiring cloud rows is the next item.
   - **Cloud rows wired, `611778e` and `dddb69b`.** The credential and endpoint logic moved into the current editor (not a remount of `ProviderSetupPanel`, which keeps its own saved list): kind mapping (`chatConnectionKind` / `cloudConnectionKind`, `features/connections/index.ts`), full endpoints per provider (`chatEndpoint`), an "API key" field stored as `credentialRef` through the existing `putProviderCredential`, Test through each provider's own adapter (`composition/chat/cloud-connection-test.ts`), status line asks for key then model. Cloud kinds are refused over `http://`; consent and cleartext rules untouched; only the opaque `sec_…` reference is in the database (unit test, and a scan of the preview's database files and web storage found no key).
     - **Proven, OpenRouter, web preview, owner's key, free model:** add → key → Test succeeded → 460 models listed → `liquid/lfm-3-1.7b:free` → real reply, after the per-session consent dialog. A wrong key gives a clear 401 message.
     - **Not proven:** the key surviving a restart. The web build keeps keys in tab memory by design, so after a reload the app asks for the key again; the iOS keychain path is covered only by a unit test with a persistent fake store. OpenAI, Anthropic, Gemini, Mistral, DeepSeek, Z.ai and Vercel Gateway are offered again on request-shape unit tests alone; none was called with a real key. Exports were checked by reading, not by running one. Desktop credential store not exercised. `tests/ui/library-connections.spec.ts` still refers to the old "Provider API key" field.
     - Checks: `lint` exit 0, `apps/mobile` typecheck exit 0, `test:mobile` 113 files, 865 pass, 1 todo.
2. "Connect a model" (onboarding and empty chat) lands on the Settings root with nothing pointing at "+ Add Server".
3. `composition/chat/provider-setup.tsx` (`ProviderSetupPanel`) is not imported anywhere, so the connection form changed in item 1 is unreachable; `openrouter-provider`, `library-connections` and `live-chat` specs still drive its labels. Remount or retire. **Retired, `86ec4b3`, `b73e23c`, `b003c96`.**
   - Removed: `provider-setup.tsx`, `lan-connection-discovery.tsx` (Settings → More servers has its own LAN finder), the form-only helpers and their tests, and `EXPO_PUBLIC_STRATA_THIS_PC_URL` from `eas.json`, `.env.example` and the release test. Docs updated to the Settings flow.
   - Specs: `openrouter-provider` (2 tests, mocked routes, made-up key), `library-connections` (4) and `live-chat` (1, skipped without `LOCALLAB_LIVE_API_BASE`) rewritten on the new shared steps in `tests/ui/settings-servers.ts`; 14 passed across phone and desktop on Chromium.
   - Checks: `lint` exit 0; `typecheck` exit 0 (116 packages); `test:mobile` 113 files, 854 pass, 1 todo (11 tests for removed helpers deleted); `test:release` 10 pass.
   - **No longer possible, compared with the old form:** the "This PC" preset; favourites; a confirmation before deleting a server (Delete in More servers acts at once); a "Custom cloud API" kind; an endpoint with a path; typing a model id by hand; browsing OpenRouter's catalogue before entering a key; "Save & chat" in one step; editing or deleting connections that exist only in the chat registry (the developer-seeded one, or any made with the old form on an existing install; they still show in Models).
   - **Found:** with two servers saved, the status line names the checked server but Models opens on the most recently saved one.
   - **Open decision:** 18 more specs (42 tests) use the old form's labels in their setup and cannot pass: `attachments-archives`, `attachments-boundaries`, `automatic-context`, `automatic-web-research`, `autonomous-web-research-tools`, `collapsible-layout`, `composer-interactions`, `context-recovery-live`, `full-response-errors`, `generation-recovery`, `onboarding`, `persona-context`, `persona-memory-boundaries`, `search-panel`, `setup-error-visibility`, `supporting-panels`, `web-research`, `workspace-files`. Migrate them onto `settings-servers.ts` or delete them.
4. The cloud provider editor asks for "Custom header name / value" while its note says "Add your API key below"; there is no field of that name.
5. Settings says "Ready · New messages use this device" on a fresh install with no model. **Fixed, `7135a7a`:** the line is derived from what the chat can answer with (`newMessageStatus()` in `features/connections/servers.ts`, `answerReadiness()` in `composition/chat/checked-server.ts`, tests in both). Fresh install now reads "Action Required · Nothing can answer yet. Download a model in Model Selection, or add a server." Checks after both fixes: `lint` exit 0, `apps/mobile` typecheck exit 0, `test:mobile` 112 files, 840 pass, 1 todo. Gap: the on-device "Ready" case with a downloaded model is unit-tested only.
6. App bar says "Connections" over a page headed "Settings", with a second in-page Back. **Fixed, `8c3334f`:** the bar shows the page name (Settings, Add Server, New / Edit connection, More servers, Remote Access); on a phone the in-page Back and repeated heading are gone; wide layout keeps its in-page buttons (checked at 1280x800). The menu entry is still "Connections".
   - **Dates and model label, fixed, `545877e`:** message and chat-list dates use the device locale (injectable locale and time zone in tests); the 18-character model label cut is removed. Unverified: the same `Intl` options on Hermes on the phone.
   - **Storage rows, fixed, `93d1e54`:** the 14 rows were the starter persona pictures; they are left out of the deletable list. Deletion code untouched.
   - Checks after these four commits: `lint` exit 0, `apps/mobile` typecheck exit 0, `test:mobile` 112 files, 844 pass, 1 todo.
7. Smaller: thread menu pushes the chat down instead of overlaying; chat title gets about 80pt; message dates fixed at DD/MM/YYYY and model label cut at about 18 characters; assistant actions wrap to several rows; Personas starter card is white in dark mode; Data → Storage lists 14 rows named "image/png · image" on a fresh install; Chat Settings panel layout; unexplained "Tools" and "Drunk" switches in group seats; possibly stale copy ("LM Studio from anywhere.", "locallab://", "Import LM Studio chat exports").

Not seen: safe areas, keyboard, native switches and pickers, VoiceOver, Dynamic Type, on-device models, voice, App Lock; rich replies (the fake model returns one line); Arena, model download, Remote Access pairing, desktop layout.

### Second pass (2026-12-23): navigation and layout

Items 2, 4 (superseded by the API key field), 6 and 7 of the list above, plus two found while retiring the old form. Web preview only, 390x844.

| Commit    | Item                             | Change                                                                                                                                                                                                 |
| --------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `8ed345d` | "Connect a model"                | Opens Add Server directly (`start=add-server`); after saving, the editor shows "One step left: choose a model for <name>." with a "Choose a model" button                                              |
| `c99b745` | Models opens on the wrong server | `modelsOpeningServer` (`composition/chat/checked-server.ts`, tested): server asked for by id, then the checked one, then the chat's, last opened, first saved                                          |
| `00fc746` | Delete a server                  | Confirmation naming the server and what is lost (key, header values, chosen model); follows the persona delete dialog                                                                                  |
| `c4cf550` | Thread menu                      | Overlays the chat instead of pushing it down (react-native-paper `Menu`)                                                                                                                               |
| `054c615` | Chat title                       | Under 600pt the inert "Chat" half of the Chat/Voice pill is gone, "Voice" stays as its own chip; title gets about 140pt instead of 80                                                                  |
| `99def1f` | Reply actions                    | Icon-only 44pt targets on one row on the phone layout; labels kept for accessibility; wide layout unchanged                                                                                            |
| `c64f02d` | Personas in dark mode            | Cards on the library default colour follow the app theme; picked colours kept, but their buttons now use the card's text colour instead of stock purple                                                |
| `9bd96c8` | Chat Settings panel              | Rows read as rows ("Not set" instead of a dash), Save filled, Cancel and Reset All outlined; typed values no longer vanish in dark mode                                                                |
| `ddfa1fb` | "Drunk" and "Tools" in seats     | Drunk explained (looser, shorter replies; sees only the newest ~512 tokens of the room). **Tools does nothing:** the driver never reads the flag; labelled "not used yet", not wired, not hidden       |
| `4150c78` | Stale copy                       | "Reach your home servers from anywhere."; import line names this app's ZIP and LM Studio formats. `locallab://` and "Engine: GGUF" left (the scheme is real; GGUF not fully proven against MLX import) |
| `1414830` | Composer reason                  | The line under the composer uses the same source as the Settings status line                                                                                                                           |

Checks, through `npx -y pnpm@8.15.9`: `lint` exit 0; `apps/mobile` typecheck exit 0; `test:mobile` 115 files, 872 pass, 1 todo. Playwright on Chromium, phone and desktop: `group-chat-stream` 1, `library-connections` 4, `openrouter-provider` 2 passed on each; `live-chat` skipped (no env).

Gaps: the overlay menu's position under the status bar and the back gesture need the phone; items 5 and 6 not screenshotted at wide widths; after onboarding the web URL keeps `start=add-server`, so a web reload reopens Add Server; the composer cannot show "needs an API key" because the chat does not know whether a key is readable; Chat Settings still says "Changes save automatically" above a Save button; `onboarding.spec.ts` and `web-research.spec.ts` click "Connect a model" and were not updated (already failing); `features/diagnostics/trace-log.ts` still writes `format: "LocalLab trace v1"` (left as a file-format identifier).

Open decisions: hide the per-person "Tools" switch until it works, or wire it; migrate or delete the 18 UI specs listed above; which of the old form's lost abilities to bring back.

## Apple's on-device model (2026-12-25, branch `ui-refinement`, commit `283b7a0`)

Goal: let a chat be answered by Apple's on-device model, the one the newer Siri uses. On the newest hardware that is AFM 3 Core Advanced (20B parameters, 8K context). Apps reach it through `SystemLanguageModel` in FoundationModels (iOS 26+); the system picks the variant for the device and an app cannot choose it. From iOS 27 the app can read which variant it got (`variant == .coreAdvanced3`).

Before this, the "Apple Intelligence" card in Models only saved a label and was shown by guessing from the iPhone model name; nothing called the model.

- **Native module (new):** `modules/apple-fm/ios` (`@locallab/apple-fm-ios`). `ios/SystemModelRunner.swift` (status, transcript replay, streaming, error mapping), `ios/AppleSystemModelModule.swift` (Expo bridge: `availability`, `start`, `cancel`, events), `src/index.ts` (chat port, text only, no tools), `src/bridge.ts`, `src/expo.ts`.
- **App:** new provider kind `apple-fm` (`composition/chat/providers.ts` and the on-device kind lists in `checked-server.ts`, `app/models.tsx`, `features/arena/load.ts`, `features/shortcuts/runtime.ts`); `platform/apple-model.ts`; the chat screen routes that kind to the new port, caps its context budget at 8192 and treats the run as on-device. The Models card now comes from what the device reports (`appleModelCard` in `packages/models/catalog`), names the variant, and "Use" saves a registration and selects it for the open chat.
- **Checks run**, through `npx -y pnpm@8.15.9`: `typecheck` exit 0; `lint` exit 0; `test:mobile` 115 files, 872 pass, 1 todo; `@locallab/apple-fm-ios` tests 10 pass; `@locallab/models-catalog` tests 11 pass; `test:release` 10 pass. `swiftc -typecheck` of `SystemModelRunner.swift` against the iOS 27.1 SDK with an iOS 17 target: clean. `expo-modules-autolinking resolve -p ios` lists the `AppleSystemModel` pod. Lockfile updated with `install --lockfile-only`; the workspace link in `apps/mobile/node_modules/@locallab/` was made by hand.
- **Simulator proof (2026-12-25):** Debug build of the whole app for the iOS simulator: `BUILD SUCCEEDED`. On a new simulator, "AI Chat Apple Model Check" (iPhone 18 Pro, iOS 27.0), driven with `idb` against Metro: the Models card read "AFM 3 Core Advanced · 20B parameters · Runs on this device · 8K context"; "Use" changed it to "In use"; a message got a streamed reply labelled "Apple Intelligence"; a follow-up that depended on the first turn was answered correctly (transcript replay works). The simulator borrows this Mac's model.
- **What the build needed on this Mac:** the prebuilt binaries for `@siteed/sherpa-onnx.rn` and `llama.rn` were missing (their install scripts had never run) and were fetched with each package's own script; `apps/mobile/ios` was a September prebuild without the scene manifest, which crashes at launch on iOS 27, and was regenerated with `expo prebuild --platform ios --clean` (the workspace is now `AIChatonMyTerms.xcworkspace`).
- **Phone (2026-12-25):** a signed Release build was installed over the existing copy on the owner's iPhone 17 Pro Max (iOS 27.2.1) with `devicectl`; the owner reported that it worked. Which variant the card named, and whether Stop was tried, were not reported.
- **Not checked:** Stop mid-reply; the card and error text with Apple Intelligence turned off or the model still downloading; a Release build.
- **Gaps:** text only (no tools, web research tools, images or JSON mode through this model); group rooms, Arena and Shortcuts still use GGUF or servers only; no tokens-per-second sample; after an app restart the card shows "Use" rather than "In use" even when the chat is on it; `deviceOffersAppleIntelligence` and `appleIntelligenceCard` in the catalog package are no longer used by the app.
- **Next:** install on an eligible iPhone on iOS 27, read the card, send a message, press Stop mid-reply, and try with Apple Intelligence turned off.

## UI affordance and feedback repair (2026-12-25, branch `ui-refinement`, commits `7ceff8a`, `ea42070`, and the follow-up below)

Owner goal: every tappable element looks tappable in every theme, every tap gets a visible answer on success or failure, and controls that are truly unfinished say `TODO` and what is needed. Audit: [docs/ui-affordance-audit-2026-12-25.md](docs/ui-affordance-audit-2026-12-25.md) (its last section records the repair).

**Done, in the working tree (not committed):**

- **Looks tappable.** `packages/ui-native/primitives`: `NativeButton` draws a missing `mode` and `mode="text"` as outlined; new `VisibleButton`, `VisibleIconButton`, `VisibleListItem` replace Paper's `Button`, `IconButton`, `List.Item` in the app; new `Tappable` replaces `Pressable` (154 sites) and draws an edge when the caller's style has none, strengthens a faint one, dims while pressed, and draws disabled fainter with a dashed edge. The edge colour is chosen to reach 3:1 against the page (`contrast.ts`); a test checks every built-in theme, light and dark. App-bar actions are outlined; radio and checkbox rows always draw their box; 37 destructive buttons use `tone="danger"`.
- **Always answers.** `apps/mobile/features/feedback/notice.tsx`: one notice pinned at the top of the screen, above sheets (`NoticeHost` in `app/_layout.tsx`). `useAnnouncedState` replaces `useState` for 79 status and error lines so the result shows in view each time it is set. A disabled button, icon button or `Tappable` stays pressable and says why (`disabledReason`, else a sentence naming the control). A control with no action says `TODO`. Unhandled promise rejections are reported in view. Named silent failures now report: sync on/off, delete message, source links, layout change, support vote and open, tool-server header save, chat-settings save.
- **Repaired.** Persona pencil scrolls the editor into view. Settings "App Lock" row opened nothing: it now opens the page that holds App Lock and says where it is. `globalThis.crypto` was undefined on the phone, so saving an integrated MCP server, a tool server and a voice import threw: `platform/crypto-global.ts` supplies it. "Test servers", Files "Reload", Memory "Refresh" and Storage "Clean temporary files" now state their result.
- **Top gap.** The thread had an 80pt empty band under the status bar: the phone app bar is hidden there, but Paper kept its 64pt outer layer, and `padding: 0` did not clear the header's 8pt top and bottom padding. `composition/chat/screen.tsx` now hides the whole header in the thread and zeroes that padding (other pages move up 8pt). Seen in the simulator on the thread and Group setup.
- **Marked TODO in the app** (tapping shows the message): Settings "Pair" under Remote Access (no pairing panel is ever passed in); group seat "Tools" switch; Arena "Full suite"; message "Branch" (in-memory copy only); Settings Terms, Changelog, Rate.

**Checks (via `npx -y pnpm@8.15.9 <script>`):** `typecheck` exit 0; `lint` exit 0; `test:mobile` 116 files, 880 pass, 1 todo (8 new tests in `features/feedback/feedback.test.mts`); `test:release` 10 pass. Simulator (iPhone 18 Pro, iOS 27.0, Debug): chat list, thread, message tools, Settings, Chat Settings, Personas, Group setup, Web research and the chat menu looked at in the default light theme, the default dark theme and one custom dark theme; the TODO, disabled-reason, persona-pencil and App Lock behaviours were confirmed by tapping.

**Not checked:** the phone (no device build was made from this tree); VoiceOver; the retro square theme; web and the wide layout; Arena races, voice mode, onboarding, theme editor, file editor and connection editor were not walked after the change. A scripted tap-everything walk was tried and is not evidence: the accessibility tree lists covered elements, so its "nothing changed" results were unreliable; only the items above were confirmed by hand.

**Known gaps:** the notice cannot draw above the native dropdown picker (`native-dropdown.tsx` uses a React Native `Modal`); switches still do nothing visible when disabled; ~70 remaining `catch` blocks are background loads and cleanup and were left alone; the 384 `disabled=` props have a generic reason except the nine given their own.

### Follow-up plan (2026-12-25)

Phase 1, done (`ea42070`): App Lock switch reveals the PIN fields and asks for the PIN to turn off; the Settings App Lock row scrolls to the section; the "Edit" beside "Run AI on this device" is removed; Chat Settings is titled "Chat settings"; disabled switches say why (`VisibleSwitch`); the picker is a Paper portal so notices draw above it.

Phase 2, done: saving an HTTP tool server was run in the simulator and works, which proves the `crypto` global (voice import uses the same call and was not run); the swallowed errors in `features`, `composition` and `app` (`.ts` and `.tsx`) were read one by one and the rest return a fallback, a typed error or a counted failure that the caller shows; voice mode, Arena, the file editor, the add-server form and Customize Chat were walked. Found and fixed there: voice chat kept saying "I'm listening" after microphone or speech access was refused (system dictation path; the Whisper path was not changed); Arena cards had no side padding. Not walked: onboarding since its first look, the full theme editor, the retro theme, VoiceOver, web.

Phase 3, waiting on the owner: persist message Branch (assistant replies first; `response_variants` already exists), give group replies tools, finish Remote Access pairing (`RemotePanel` is mounted nowhere and nothing builds its engine). Owner items: Arena Full suite definition, Terms, Changelog, Rate.

**Checks after phase 2:** `typecheck` exit 0; `lint` exit 0; `test:mobile` 116 files, 880 pass, 1 todo.

### Automated walks (2026-12-25, commit `ad49385`)

Two Playwright specs walk the web build on the phone layout. Run them with `LOCALLAB_UI_BROWSER=chromium` (this Mac's managed Chrome ends the session).

- `tests/ui/dead-taps.spec.ts`: taps every control on 24 pages. The app judges each press (`packages/ui-native/primitives/src/tap-audit.ts`, off unless a test sets `__LOCALLAB_TAP_AUDIT__`). It skips destructive and system-dialog controls, and lists but does not fail taps it cannot judge. Last full run before the final web-disabled change: 24 of 24 passed.
- `tests/ui/control-edges.spec.ts`: every control has a 3:1 edge or a distinct fill, in the default and Messenger themes, light and dark, 24 pages. 4 of 4 passed. `LOCALLAB_UI_SNAPSHOTS=1` adds screenshot comparison; no reference images have been made.

Found and fixed by them: Back did nothing on Arena, Shortcuts, Parameters and the shortcut result page when opened from a link; nine plain-text links; expandable rows and tonal buttons without an edge; selected and disabled state not reported to the browser (disabled controls now sit in a `display: contents` wrapper carrying `aria-disabled`, web only).

Not done: the older suite (`tests/ui`, 142 tests) was mostly failing before this work (2026-12-23: desktop 11 passed / 53 failed) and was not repaired; a full run on this tree had not finished when this was written. The colour themes (teal, amber, forest, rose, slate) cannot be chosen in the app: nothing opens the per-chat theme editor that lists them. The owner has decided to keep the app free and not take on more work here for now.

### Chat settings layout review (2026-12-26)

Owner report: Chat settings is too tight in places, some components look wrong, and there is an odd shadow on the corners.

- Corner "shadow": each section card drew two borders with different radii (the card and the accordion inside it). Now one border, in the visible edge colour. `features/chat-settings/screen.tsx`.
- Off switches had no visible track on dark or tinted pages. `VisibleSwitch` now sets the off track from the theme.
- `Tappable` pads each axis the caller left unpadded, so text no longer touches a drawn border (Look & feel, Model Parameters).
- New shared rows in `packages/ui-native/primitives/src/setting-rows.tsx` (`SettingStack`, `SettingRow`, `SettingGroup`, `SettingSwitchRow`, `SettingStepperRow`, `SettingChoiceRow`). The Appearance section uses them: steppers are 44pt minus / value / plus, Character expressions and Outfit changes list their choices instead of a button that unfolds more buttons.
- Analytics consents are switches, not sentence buttons. Benchmark controls wrap instead of running off the screen. Backup fields are outlined. Support buttons have space between them.
- Checks (`npx -y pnpm@8.15.9 <script>`): `typecheck` exit 0, `lint` exit 0, `test:mobile` 116 files, 880 passed, 1 todo. Looked at in the simulator, dark custom theme only. Not checked: light theme, wide layout, the phone, the Playwright walks after this change.
- Walks: the edge check now covers all seven built-in themes, light and dark. The five colour themes have no chooser, so the walk selects them through `__locallabSetThemeId`, published only when a walk asks (`features/themes/provider.tsx`). The dead-tap walk now fails on an unjudged tap unless it is declared in `ALREADY_CHOSEN`. Result on `d08a7f1` (Chromium, phone project, `LOCALLAB_UI_BASE_URL=http://localhost:8082`): edge check 14 of 14; dead-tap walk 23 of 24 in the full run, where Library failed because the browser closed mid-test while the phone build was compiling, and Library passed when re-run alone.
- Not done: other screens still lay their rows out by hand; only Appearance uses the shared rows. The page shows "Chat settings" in the bar and "Chat Settings" again as a heading.
- Results of the full Playwright run on `ad49385`: edge check 4 of 4, dead-tap walk 24 of 24 (351 taps, 8 unjudged, all options that were already chosen), older suite desktop 13 passed / 49 failed / 9 skipped, phone 6 / 56 / 9.

### Card edges (2026-12-26)

Owner report: the corner "shadow" is in lots of other places, for example the models list.

- Cause here is different from Chat settings. Cards drew a 1px `outlineVariant` border, which in the default dark theme is about 1.3:1 against the page: the straight sides vanish and only the rounded corners show.
- `containerEdgeColor` (`packages/ui-native/primitives/src/contrast.ts`) picks the quietest of `outlineVariant`, a half-way tone and `outline` that reaches 1.8:1 against the card and the page. Used by `NativeSurface`, the dropdown sheet, and the card borders in transcript, history, group chat, persona generator, chat settings, Messenger desktop, the chat screen and the two tool-server panels. Hairline dividers and disabled-button edges keep `outlineVariant`.
- Checks (`npx -y pnpm@8.15.9 <script>`): `typecheck` exit 0, `lint` exit 0, `test:mobile` 116 files, 880 passed, 1 todo. Looked at in the simulator, default dark theme: models, chat list, Settings. Not checked: light theme, the phone, the Playwright walks after this change.

## T179 device proof (P12, persona group chat)

Card `plans/tasks/P12/T179.md`. Evidence `docs/implementation/evidence/parity/t179/README.md`. No evidence commits since 2026-10-22.

| Row                                                                  | Status                                     |
| -------------------------------------------------------------------- | ------------------------------------------ |
| 1 pinned build + id recorded                                         | done (build 24, `8951af8`)                 |
| 2 both GGUF downloads + integrity pass                               | pending device                             |
| 3 benchmark matrix (models × seats × orders)                         | in progress                                |
| 4 lifecycle (background / Stop / model switch / memory)              | pending device                             |
| 5 Liquid rows, including LFM3 1.7B / VL / Omni                       | pending device                             |
| 6 avatars pick / replace / remove                                    | pending device                             |
| 7 starter-pack busts on fresh install                                | pending device (web equivalent proven)     |
| 8 continuity rerun (no `Name:` prefixes, bench self-naming, spacing) | pending device (unit and web proof passed) |

Open defects, device-proven:

- **Parroting:** persona replies echo the preceding seat; up to 16/45 exact-duplicate pairs at five seats (build 27). The standalone card stays open.
- **HauhauCS Qwen3.5 2B crash:** SIGABRT from an uncaught C++ throw in llama.rn `common_sampler_init` at the first `json_object` selector. The JS grammar guard (T183) shipped; the native error conversion in `modules/gguf` is still owed.
- Thermal state and peak RSS are not observable in-app. Record the gap; never read `unknown` as nominal.
- Default-model decision (Liquid vs Qwen) is deferred until row 3 closes.

Signing caveat: the reused ad hoc profile predates the memory entitlements, so preview builds 24+ run without Extended Virtual Addressing / Increased Memory Limit until the owner regenerates it.

## Deferred (not in the current work)

- Per-seat models in group rooms, and with it "Save memory on local models". Every seat uses the room's one shared model today.
- Remote providers as a room's shared model. Until then, concurrent replies run only against the dev harness.
- Mention-only group turns ("Talk when mentioned", "Choose who speaks").
- Native widget / Live Activity bridge and a watch client (`modules/widgets`, `modules/app-intents` are contracts only).
- Low-battery sync deferral has no sync port.
- A queued image job does not paint a sprite back into the expression grid.
- Full suite Arena content stays blocked. PC voice falls back to the phone. Large v3 Turbo has no on-device file.
- Repo weight: `lm-mini-screenshots/` (90 MB) and `submission/` (27 MB) stay tracked, by owner decision.
- The relay trust boundary (`services/relay`) has tests in CI but has not been audited.
- `plans/status/README.md` ledger (128 unfinished cards as of 2026-10-18) has not been reconciled with work since.

## Standing rules

- App Review submission and public release are owner-only. Never `--auto-submit`; keep release manual.
- A build record in `docs/builds/` is written only from a real artifact or Apple readback, never from intent.
