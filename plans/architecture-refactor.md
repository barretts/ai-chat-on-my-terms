# Architecture refactor plan

Written 2026-12-26 from the architecture review of the same day. Status: **planned, not started.** Progress is recorded in [STATUS.md](../STATUS.md), not here; this file changes only when the plan itself changes.

## Objective

Four structural changes, with no change to what the app does:

1. The chat screen stops being the application. Startup, the send path and the settings panels move out of `apps/mobile/composition/chat/screen.tsx`.
2. Every SQLite table is created by the migration runner in `packages/schema`, and connections live in one store.
3. Code that no screen reaches is archived or kept by an explicit owner decision.
4. The workspace shrinks from 121 packages to about 15.

Done means: `screen.tsx` is under 800 lines and constructs no store; no `CREATE TABLE` exists outside `packages/schema` (the Rust companion excepted); one connections table; every remaining package is imported by an app or by a test; all checks in "Gate" below pass at the end of every phase.

## Rules for the whole refactor

- Branch `arch-refactor` off `main`. One step, one commit, each commit revertable on its own. Nothing is pushed or merged unless the owner asks. Commit messages carry no co-author line.
- A step moves code or changes structure. It does not fix a bug, rename a label or change copy. A bug found on the way is written in STATUS.md and fixed in its own commit, before or after the step, never inside it.
- No new state library, router or test framework. The pattern to copy is the one already in the repo: `composition/chat/group-driver.ts` (plain TypeScript, injected ports, tested without rendering).
- Phases run in the order below. **Amended 2026-12-27:** steps 2.1 to 2.3 were done while phase 1 waits for the owner's answer on step 1.7, because they do not touch the chat screen and the phone readback they needed was available. Each phase ends with `main`-quality code, so the refactor can stop after any phase and still be a net gain.
- While phase 1 is open, other work on `screen.tsx` waits or lands first; the file cannot take two streams of edits.

## Gate (run at the end of every step unless a step says otherwise)

Through `npx -y pnpm@8.15.9 <script>` on this Mac: `lint`, `typecheck`, `test:mobile`, `test:packages`, `test:release`. At the end of every phase, additionally: the two Playwright walks (`tests/ui/dead-taps.spec.ts`, `tests/ui/control-edges.spec.ts`, `LOCALLAB_UI_BROWSER=chromium`), `group-chat-stream`, `library-connections`, `openrouter-provider`, and the specs added in phase 0. Record exact counts in STATUS.md.

The UI specs run against a static web export of the commit being checked (`expo export --platform web`, served on its own port, `LOCALLAB_UI_BASE_URL`), so that editing the tree while a forty-minute walk runs cannot change what is being tested. `group-chat-stream` needs the dev harness and runs against `expo start --web` while nothing is being edited.

Checks this Mac cannot make are listed per phase as **owner checks**. A phase is not closed until they are done or explicitly waived by the owner in STATUS.md.

## Stopping and recovery

- A step that fails the gate is fixed inside that step or reverted. Two failed attempts at the same step: stop, write what was tried and what failed in STATUS.md, and ask.
- A step that turns out to need a behaviour change to proceed: stop and ask. Do not widen the step.
- A schema step that fails the snapshot comparison (phase 2) is never forced through; the migration is rewritten before it is committed, because a committed migration is immutable.

---

## Phase 0: safety net

Nothing is moved until what exists is pinned.

| Step | Work                                                                                                                                                                                                                                                                                                             |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1  | Record the baseline: run the full gate on `main` and write the counts in STATUS.md.                                                                                                                                                                                                                              |
| 0.2  | Solo-chat spec against `tools/fake-model-server.mjs`, phone and desktop projects: add server, choose model, send, see the streamed reply, Stop mid-reply, regenerate, leave and reopen the chat, reload. Modelled on `group-chat-stream.spec.ts` and `settings-servers.ts`.                                      |
| 0.3  | Schema snapshot test (`apps/mobile/platform/schema-snapshot.test.mts`): run the migration chain on an empty in-memory database, then every self-made `CREATE … IF NOT EXISTS` statement found by the inventory tool, and compare the sorted `sqlite_master` with a checked-in snapshot. This is the definition of "the schema today". |
| 0.4  | **Amended 2026-12-26:** no checked-in database file. The "existing install" case is built inside the test at step 2.1 (old chain, then every self-made table, then the new migration), and connection rows for step 2.4 are written through the real repository classes. What a file would have added, the shape of tables on a real upgraded phone, is covered by reading `sqlite_master` back from the owner's iPhone before 2.1 is committed. |
| 0.5  | Inventory, written to `docs/schema-inventory.md` by `tools/schema-inventory.mts`: every table and index created outside `packages/schema` (98 table statements in 55 files, 92 tables, 20 indexes on 2026-12-26), its file, whether the same table is also in the migration chain, and whether backup, archive or sync code names it. Phases 2 and 3 are planned from this file. |

Gate: the standard gate. No owner check.

## Phase 1: take the app out of the chat screen

Today `screen.tsx` is 5,974 lines; `CompleteChatScreen` runs from line 518 to about 5700; it opens the database, builds a 28-field `ChatRuntime`, holds a `send` callback of about 1,000 lines (from line 1928), and renders settings, personas, history, memory, voice, tools, archives, files and media as panels. Twenty other files call `openMobileDatabase()` on their own.

| Step | Work                                                                                                                                                                                                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.1  | Move the startup block (the effect near lines 926–1170) into `composition/runtime/create.ts` as `createAppRuntime()`, a plain async function returning today's `ChatRuntime` minus `conversationId`. The screen calls it. No other change.                                                                                                                                           |
| 1.2  | **Amended 2026-12-26.** One runtime for the life of the app, held by `composition/runtime/shared.ts` (`acquireAppRuntime()`), the same way `platform/database-open.ts` holds the one connection; no React provider is needed for that. `createAppRuntime()` runs once per launch; what belongs to one visit of the chat screen (which chat is open, setup style, fallback model) is `openChatSelection()`. Startup errors keep their current text and Retry. Leaving the chat screen stops its reply and speech and no longer disposes the stores. |
| 1.3  | **Amended 2026-12-26: dropped as written.** `openMobileDatabase()` is already one shared connection, and sending `app/index.tsx` and onboarding through the runtime would start the whole chat startup before onboarding finishes. What remains: a route that rebuilds stores the runtime already holds (`group-chat-route.tsx`, `app/models.tsx`) takes them from `acquireAppRuntime()` when it is converted in step 1.6. |
| 1.4  | Extract `send` into `composition/chat/session/` as plain TypeScript, in slices, one commit each, each with tests in the style of `group-driver.test.mts` using a fake `ProviderPort`: (a) resolve connection, model and consent; (b) settings, context budget and attachments; (c) tools and web research wiring; (d) run, stream and stop; (e) after the run: memory extraction, reply timing, title. |
| 1.5  | Give the session an explicit state (`idle`, `preparing`, `streaming`, `stopping`, `failed`) replacing the `sendPending` and `activeRun` refs and `activeStop` state. Transcript state (`users`, `assistants`, `branches`, title) moves into the session and the screen subscribes with `useSyncExternalStore`.                                                                      |
| 1.6  | Each panel becomes a self-contained screen that takes the runtime from context instead of props threaded through the chat screen. One panel per commit, smallest first: diagnostics, archives, workspace files, memory, tool settings, media, speech and voice, history, personas, settings root.                                                                                    |
| 1.7  | On the phone layout each of those is an Expo Router route. On the wide layout the same component is mounted in the side pane, as `docs/collapsible-layout.md` describes. **Decision needed before this step** (see below).                                                                                                                                                           |
| 1.8  | What is left in `screen.tsx` is the thread: header, transcript, composer, context bar. Add a test that fails if the file exceeds 800 lines or contains `new SQLite`.                                                                                                                                                                                                                 |

Gate: standard, plus the phase-end UI specs. The dead-tap walk must still reach the same 24 pages.

Owner checks, on a physical iPhone from a build of the branch: send and Stop with an on-device model; a reply that continues while the app is in the background (Live Activity switch on); App Lock on resume; voice chat; photo attachment. These paths are covered only by typecheck today and move in steps 1.4 and 1.5.

Risk: step 1.4 is the only step in the plan where behaviour can drift silently, because the callback closes over about forty pieces of component state. Mitigation: slice (d) goes last among the risky ones only after 0.2 is green on both projects, and each slice passes values in explicitly rather than reading shared mutable state.

## Phase 2: one owner for the schema

Migrations 0001–0010 define 41 tables. The inventory from 0.5 lists 92 tables created elsewhere with `CREATE TABLE IF NOT EXISTS`; 22 of them duplicate tables in the chain. A fully used install has 116 tables and 27 named indexes.

| Step | Work                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1  | Migration `0011_adopt_local_tables.sql`: the exact DDL of every ad hoc table, each still `IF NOT EXISTS`. On an existing install it does nothing; on a fresh install it creates what the stores used to. Proof: after migration, an empty database and an "existing install" database (old chain plus every self-made table, built in the test) both match the 0.3 snapshot exactly. Before committing, read `sqlite_master` from the owner's iPhone and compare it with the snapshot: a table whose shape on the phone is older than today's statement needs its own repair in this migration. Regenerate and check the embedded data.                                                                                          |
| 2.2  | Remove the DDL from the stores, one family per commit. **Amended 2026-12-27:** stores under `packages/` and `modules/` keep theirs until phase 4, because their own tests run without the app's migrations; the snapshot test fails if any of those statements stops matching its migration. The in-place rebuild in `web-research-settings.ts` stays in its store. Semantic search and the compatibility probes are not adopted by 0011 and keep creating their own tables. **Done 2026-12-28** for `packages/` and `modules/` as well; their tests take the tables from `packages/schema/migrations/test-support.ts`. |
| 2.3  | Migrations run when the database opens. A test fails on a table created outside the migration chain that is not already known, and on a store statement that differs from the database's own. Rule added to `CLAUDE.md`. |
| 2.4  | One connections store. Migration `0012` creates the single table and copies rows from `provider_connections_local` and `chat_provider_connections`, keyed by the existing ids, with the model selection and cleartext grant as columns. `SQLiteConnectionRepository` and `SQLiteChatProviderRegistry` become one class; `connection-catalog.ts` and its import table go. The old tables stay, unread, for one released build, then `0013` drops them. **Done 2026-12-28, with three differences:** (a) the table is `connections` with one row per id and two halves, the saved server (name, kind, host, credentials, position) and what a chat uses (`chat_kind`, `endpoint`, `model_id`, the grants); which connection a chat uses moved to `connection_selections`, because the old selections table has a foreign key to the old registrations table. (b) All SQL is in one class, `SQLiteConnectionStore` (`apps/mobile/features/connections/store.ts`); `SQLiteConnectionRepository` and `SQLiteChatProviderRegistry` remain as two short views of it under their old names, so their 27 callers did not change. (c) `connection-catalog.ts` is now a ten-line function over the store, and its import table is replaced by the `chat_offered` column. The Models screen's own table (`model_manager_selections_local`) is unchanged. The migration that drops the four old tables is not written: it belongs after one released build. |
| 2.5  | New preferences from now on go in one `app_prefs(scope, key, value_json)` table; existing single-row preference tables move only when their feature is next touched. No bulk move. **Done 2026-12-28:** migration `0013_app_prefs.sql`, `apps/mobile/platform/app-prefs.ts`, rule in `CLAUDE.md`. The migration that later drops the old connection tables is therefore `0014`. |

Gate: standard, plus `test:schema`, `check:embedded`, `test:storage`, and the snapshot and fixture tests.

Owner check for 2.4, required, not waivable: install the branch build **over** an existing install that has a saved local server, a saved cloud server with a real key, and a chat using each. Both must still answer without re-entering anything. Secrets are stored as references and are not touched, but this is the one step that rewrites user data.

Out of scope: the companion's own database (`apps/companion/platform/storage/mod.rs`); splitting JSON columns into real columns.

## Phase 3: decide what unreached code stays

About 45 packages are imported by no app code. Some are test helpers or native modules that link without an import and stay. The rest need a decision per family. Nothing in this phase is done without the owner's answer.

| Family                                                                                                   | State today                                                                                                                              | Recommendation                                                                                         |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `services/api` and its ten feature folders, `tools-hosted-search`, `tools-sandbox`, `security-recovery`  | Server is a `/health` endpoint; the app never calls it                                                                                   | Archive                                                                                                |
| `@locallab/billing`, `@locallab/entitlements`, `features/billing`                                        | App stays free by owner decision; **but `BillingProvider` is mounted in `app/_layout.tsx` and App Lock reads it** (`ProAwareLockProvider`) | Replace the provider with a constant "everything unlocked", then archive                               |
| `features/account`, `community`, `support` providers                                                     | Mounted in the root layout; depend on the absent API                                                                                     | Owner decides; if the API is archived these go with it                                                 |
| Ten `workflows-*` packages, `automation`, `app-intents`                                                  | Reached only through `workflows-integration`                                                                                             | Keep what Shortcuts actually calls; archive the rest                                                   |
| `sync-*`, `icloud`, `remote-integration`, `features/sync`, `persona-sync`, `remote`                      | Built, no screen mounts them; pairing is on the Phase 3 list in STATUS.md                                                                | Keep (the companion route is part of the product promise); mark as unreached in STATUS.md             |
| `features/watch`, `widgets-ios`, `live-activity`, `modules/widgets`                                      | Contracts only; rows already hidden                                                                                                      | Archive except the Live Activity preference, which the send path reads. **Done 2026-12-28** (`archived/code/watch-widgets/`)                                 |
| `mlx-ios`, `usb-ios`, `downloads-ios`, `compat-*`, `arena-engine`, `lan-discovery`                       | Used through relative paths or native linking, not by package name                                                                       | Keep; fix the six deep relative imports so they are imported by name                                   |

Archive means `git mv` to `archived/code/<family>/`, outside the pnpm workspace, with a one-line README saying what it was and the commit it left at. One family per commit. `plans/status/README.md` and the README feature table are corrected in the same commit.

Gate: standard, plus a Metro web export (`export:web`) to prove nothing archived was bundled.

## Phase 4: fewer, larger packages

Done last, on the smaller tree, because it rewrites import paths everywhere and would conflict with every other phase.

Target layout. Native modules under `modules/` stay one package each, because Expo autolinking needs that.

| New package                 | Absorbs                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------ |
| `@locallab/contracts`       | contracts, service-contracts, capabilities                                           |
| `@locallab/storage`         | schema, storage/sqlite/\*, storage/blobs, jobs                                       |
| `@locallab/chat`            | chat/engine/\*, chat-projection, chat-history, context, parameters, conversations, attachments, archives |
| `@locallab/providers`       | all provider adapters, conformance, network-http                                     |
| `@locallab/models`          | models/\*                                                                            |
| `@locallab/tools`           | tools/\*                                                                             |
| `@locallab/personas`        | personas/\*, memory/\*                                                               |
| `@locallab/groups`          | groups/\*, arena                                                                     |
| `@locallab/media`           | media/\*                                                                             |
| `@locallab/speech`          | speech, speech-system, audio                                                         |
| `@locallab/remote`          | remote/\*, sync/\*, security                                                         |
| `@locallab/ui`              | ui-native, ui-tokens, themes, appearance, localization                               |
| `@locallab/testkit`         | testkit, compat-probes                                                               |

| Step | Work                                                                                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1  | **Done 2026-12-27, simpler than planned:** `vitest` is a root dev dependency and the 18 root scripts call `vitest run <path>` directly. No root config was needed: the workspace uses the hoisted linker, so the runner already resolves from the root. |
| 4.2  | One family per commit, providers first (ten packages, one consumer file). Each old package becomes a folder and a subpath export, so `@locallab/provider-anthropic` becomes `@locallab/providers/anthropic`. Imports are rewritten by a checked-in codemod script, not by hand. Tests move with their source. |
| 4.3  | After each family: `pnpm install --lockfile-only`, a real `pnpm install` (no hand-made links), then the gate.                                                                                                                                                                         |
| 4.4  | Collapse the root scripts and the CI workflow to match (done with each merge); retire the "each card owns a disjoint subpath" rule in `plans/01-architecture.md` (done 2026-12-27); the README names no package layout, so nothing to change there. |

Gate: standard, plus `export:web`, `desktop:bundle`, and a Debug iOS simulator build after the storage, chat and providers commits (Metro resolves subpath exports differently from Node; the simulator build is what proves it).

Owner check: one device build at the end of the phase; first launch, one on-device reply, one server reply.

---

## Decisions needed from the owner

1. **Before step 1.7:** on a phone, should each settings area become its own URL and back-stack entry (recommended; it also fixes the web reload reopening the wrong page), or stay as in-screen panels with only the code moved?
2. **Before phase 3:** the keep or archive answer for each family in the table.
3. **Before step 2.4:** which build carries the connections migration, since it needs the over-install check on a phone.

## What this plan does not do

Fix the parked UI specs (18 specs, 42 tests) except where a moved screen makes one trivially repairable; add features; change the Rust companion or the relay; split `chat-settings/screen.tsx`, `personas/screen.tsx` or the other 1,500-line screens (worth doing, later, by the same method as step 1.6).
