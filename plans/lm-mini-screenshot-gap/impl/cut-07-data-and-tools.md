# Cut 7 — The promises that are already half true

State: **queued**. Not implemented. Not a ledger card. Do not mint a task ID.

Source: [12-priority.md](../12-priority.md) Cut 7, and [11-data-tools-platform.md](../11-data-tools-platform.md) except the pieces Cut 6 owns (the settings map, the catalog, the image screen). The tools page ships here. Pairing’s row and diagram are specified in [cut-06-servers-models-images.md](cut-06-servers-models-images.md). This cut does not build them again. It checks that the row still opens pairing.

Depends on: Cut 4 for the single reasoning value, and Cut 6 for the settings section that links here. Do not start Cut 8 in the same step.

Deferred proof: T159E for lock, data, and consent. Tools loops are T159G.

Owned paths: `apps/mobile/features/memory/screen.tsx`, `apps/mobile/features/app-lock/`, `apps/mobile/features/tool-settings/screen.tsx`. All exist. Storage, About you, and export-all need a data screen; the file was not opened and may not exist yet.

## About you

- **Behavior:** A single blurb, separate from memory facts, capped at 1500 characters, sent with a new chat, and absent from the next chat when cleared. It does not create a memory row by itself. Name is a field on the same screen.
- **Surfaces:** a data screen linked from settings. The memory screen stays the fact list.
- **Already exists:** File 11 says there is no About you blurb, and that memory facts exist. Unverified.
- **Check:** A data test includes the blurb in one chat’s context and not the next after clear, and asserts no new memory row.
- **Out of scope:** Using the capture’s example sentence as a default memory.
- **Open question:** none.

## Memories

- **Behavior:** A fact can be opened, edited, and deleted. A deleted fact is not sent again. The sheet’s promise is that a fact said once can be offered back later. The illustration sentence is not seeded.
- **Surfaces:** `apps/mobile/features/memory/screen.tsx`.
- **Already exists:** File 11 says the memory screen already does see, edit, and delete, and that the gap is the promise that a fact is offered back. File 02 says facts can be scoped to a persona. Unverified.
- **Check:** A memory test deletes a fact and asserts the next chat context omits it. `pnpm test:memory-extraction` only if extraction changes.
- **Out of scope:** Folding About you and the group scene into this list.
- **Open question:** none.

## App lock without a gate

- **Behavior:** Remove the billing gate. Lock when they leave. Face ID or PIN opens it. A wrong PIN does not reveal the list. Turning the lock off requires the PIN. Grace choices are the ones file 11 names from the public inventory: immediate, 15 seconds, 1, 5, 15 minutes, and an hour. PIN stays on the device.
- **Surfaces:** `apps/mobile/features/app-lock/`.
- **Already exists:** File 11 says app lock exists behind a billing gate. The files exist. The gate and the grace list were not re-read, so both are unverified.
- **Check:** An app-lock test turns the lock on with no purchase state, rejects a wrong PIN, and requires the PIN to disable. Biometrics on a device is T159E.
- **Out of scope:** A store product that unlocks the lock.
- **Open question:** none. The grace list is from the inventory file 11 cites, not from a menu the screenshots opened. Ship those values because file 11 already chose them. Do not add others.

## Storage

- **Behavior:** A list of chats, models, images, and files, biggest first, with multi-select delete. Temporary cleanup removes temps and not models or chats. Deleting a model here is the same delete as in the catalog.
- **Surfaces:** a storage screen. Catalog delete stays the models screen from Cut 6.
- **Already exists:** File 11 says there is no storage cleaner. Unverified.
- **Check:** A storage test sorts fixture sizes, cleans a temp file, and leaves a model file in place until the model delete action runs.
- **Out of scope:** The sheet’s marketing illustration as a second product.
- **Open question:** none.

## Export all and import

- **Behavior:** Export all produces a ZIP with markdown plus JSON that round-trips. Import accepts an LM Studio markdown export or zip, creates chats, names a bad file, and does not fail the whole archive for one bad file.
- **Surfaces:** data screen. One chat’s five formats stay Cut 1. `pnpm test:backup` exists and must not be treated as this feature unless the test is actually about chat import.
- **Already exists:** File 11 says import/export claims exist, and that the backup wizard does not. What those claims cover is unverified.
- **Check:** A data test exports two fixture chats, imports a fixture markdown file, and reports one named bad file without dropping the good ones.
- **Out of scope:** Encrypted cloud backup. File 11 says the row stays absent until a real passphrase design exists. Do not draw the cloud sheet.
- **Open question:** none.

## Tools page

- **Behavior:** Title **Tool calling**. Sections match file 11: enable, web search, SearXNG with a URL, integrated MCP with add and `mcp.json` import, ephemeral HTTP MCP with a name, URL, and optional headers, unlimited with a visible Stop, structured output, and the same reasoning value as Cut 4. Browse examples is a short doc page, not an installer and not a marketplace. Web search off means the composer Search pill does not claim search will run. SearXNG on uses that URL and no other. Stop aborts a tool loop even when unlimited is on. Structured output asks for JSON and surfaces a failure when the reply is not JSON. Unlimited off asks for a number.
- **Surfaces:** `apps/mobile/features/tool-settings/screen.tsx`. `pnpm test:tool-settings`.
- **Already exists:** File 11 says tool settings exist. Which of these sections already render is unverified. The screen file exists.
- **Check:** `pnpm test:tool-settings` for the sections, the SearXNG URL, import versus ephemeral, Stop during an unlimited fixture loop, and a non-JSON failure. `pnpm test:composer` asserts the Search pill copy when search is off.
- **Out of scope:** A premium search product. A public MCP directory.
- **Open question:** The add forms were not opened. File 11 already chooses name, URL, and optional headers for ephemeral HTTP. Do not add fields beyond those.

## On-device analytics

- **Behavior:** A chart of messages, first-token time, and per-model speed, saved on this device. It does not create an account and does not sync.
- **Surfaces:** a data or advanced screen. Arena’s anonymous sharing stays the Cut 8 switch.
- **Already exists:** File 11 says there is no analytics chart. Unverified.
- **Check:** An analytics test records a fixture model’s timing on device storage and shows it without a network call.
- **Out of scope:** “Saved privately to your account.”
- **Open question:** none.

## Not this cut

- **Behavior:** No screen in this set shows a price, a FREE badge, or a Pro lock. The public feature-request board is not built. A support row may open mail or a feedback form with a title, a description, and an optional attachment. No votes, comments, quota, or admin thread.
- **Surfaces:** settings support row.
- **Already exists:** File 11 says the board is not a chat gap. Unverified whether any board route exists. If one exists, this cut does not extend it.
- **Check:** A settings test finds no price string on the data and tools screens, and the support action does not open a vote list.
- **Out of scope:** Changelog, privacy, terms, rate, and docs, which stay links.
- **Open question:** none.

## Pairing check only

- **Behavior:** If Cut 6 shipped the Remote Access row, this cut does not rebuild it. The check is that the row still opens pairing and shows unpaired, paired, or relay unreachable.
- **Surfaces:** the Cut 6 row.
- **Already exists:** Specified in Cut 6. Unverified.
- **Check:** Re-run the Cut 6 pairing navigation test. Do not add a second diagram.
- **Out of scope:** A second pairing screen.
- **Open question:** none.
