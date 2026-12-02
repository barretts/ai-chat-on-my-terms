# Cut 1 — Home and the thread tell the truth

State: **implemented**. This is an implementation plan, not a ledger card. Do not mint a task ID.

Source: [12-priority.md](../12-priority.md) Cut 1, [01-home.md](../01-home.md), [04-chat-thread.md](../04-chat-thread.md). Success is the criteria in those two files that do not depend on compact, branch, or the call loop.

Depends on: nothing in the later cuts. Do not start Cut 2 in the same step.

Deferred proof, not this cut’s smoke: T159F for chat and history on a device. A fixture or browser pass stays labeled fixture.

Owned paths an implementer may edit: `apps/mobile/features/history/screen.tsx`, `apps/mobile/app/chat.tsx`, `apps/mobile/features/composer/`, `apps/mobile/features/transcript/`, and tests next to those surfaces. The three preserved group-composition files and `lm-mini-screenshots/` stay untouched.

## Chats and Groups on one list

- **Behavior:** One home list. A pill switches **Chats** and **Groups**. There is no screen title. The gear still opens settings. The folder icon still opens Library folders.
- **Surfaces:** `apps/mobile/features/history/screen.tsx` (path exists). File 01 says this screen is Recent / Archived today.
- **Already exists:** File 01 says history can find, archive, and delete chats, and that group rooms are a different panel. Behavior unverified this pass.
- **Check:** `pnpm --filter @locallab/models-imports exec vitest run --root ../../.. apps/mobile/features/history/history.test.mts` covers the pill, and a cold open shows chats without a settings visit.
- **Out of scope:** Building the group room (Cut 2) or Arena (Cut 8).
- **Open question:** none.

## Empty groups and the fabs

- **Behavior:** Groups with no rooms shows the three-person empty state, the explanation, and **+ New Group Chat**. The fab follows the tab: **Chat** (speech bubble) or **Group** (person-plus). One tap starts a solo chat, or opens the existing new-group flow.
- **Surfaces:** history screen; the existing new-group door, which file 10 says is the same door as the overflow. `apps/mobile/features/group-setup/screen.tsx` exists. Do not restyle that screen in this cut.
- **Already exists:** File 01 says there is no labeled fab and no empty group state on this list. Unverified.
- **Check:** The history test shows the empty copy and that each fab reaches the existing create path in one action.
- **Out of scope:** Rewriting talk-mode labels. That is Cut 2.
- **Open question:** none.

## Recent, Archived, and folders

- **Behavior:** Recent / Archived stays a filter inside Chats, or inside the overflow, not the identity of the screen. Folders stay. Archive remains available without Select.
- **Surfaces:** history screen. File 01 says folders are reached from this screen through Library.
- **Already exists:** File 01 says Recent / Archived, per-row archive and delete with undo, and Library folders. Unverified.
- **Check:** A history test archives a row from the row menu and finds it again under Archived.
- **Out of scope:** A new folder model.
- **Open question:** none.

## Persona strip

- **Behavior:** Pulling down, or an affordance with the same result, shows saved personas and then **New Persona**. Tapping a persona opens the persona screen that already exists. **New Persona** opens the existing create path.
- **Surfaces:** history screen; `apps/mobile/features/personas/screen.tsx` (path exists).
- **Already exists:** File 02 says opening a persona opens a form, not a stage. The strip must not build the stage.
- **Check:** A history test reveals the strip and records that the tap target is the existing persona route.
- **Out of scope:** The stage, expressions, and face crop (Cut 2).
- **Open question:** none.

## Search

- **Behavior:** Overflow **Search** replaces the header with **Search conversations…** and a clear control. The list filters titles and previews while typing. Clear returns the full list. The Chat fab stays.
- **Surfaces:** history screen.
- **Already exists:** File 01 says search is always in the header. This cut moves it into the overflow mode the screenshots show. Unverified.
- **Check:** The history test matches a preview line and restores the full list when the field is cleared.
- **Out of scope:** Semantic search (Cut 6, behind Advanced).
- **Open question:** none.

## Select

- **Behavior:** Overflow **Select** replaces the header with a count, close, select-all, move-to-folder, and delete. Rows gain checkboxes. Delete still confirms. Entering Select dismisses the keyboard. Close returns a normal list.
- **Surfaces:** history screen and the folder move the Library already has.
- **Already exists:** File 01 says there is no multi-select. Unverified.
- **Check:** The history test selects more than one row, moves or deletes, and asserts the keyboard is not left up.
- **Out of scope:** Making Select the only way to archive.
- **Open question:** none.

## Row overflow

- **Behavior:** A row keeps avatar, title, preview, and a human day/month/year date. Its overflow still renames, archives, and deletes without entering Select.
- **Surfaces:** history screen.
- **Already exists:** File 01 says archive and delete exist on the row and does not mention rename. Rename is part of the experience to build. Whether rename already exists is unverified.
- **Check:** The history test opens the row menu and completes archive without Select.
- **Out of scope:** New row metadata.
- **Open question:** none.

## Group rows

- **Behavior:** A group row uses a group mark when it has no shared picture, and opens the existing group thread.
- **Surfaces:** history screen; the existing group thread route. Do not edit the three preserved composition files to create that route.
- **Already exists:** File 01 says group rooms are a different panel. Whether a saved room already reopens is unverified. If no route exists without those files, show the row and stop at the existing door rather than editing the preserved files.
- **Check:** A history test opens a fixture group row and records the route it used.
- **Out of scope:** The room’s talk-mode screen (Cut 2).
- **Open question:** none.

## Thread header and title card

- **Behavior:** The thread header has back, the persona face, a **Chat | Voice** pill, and overflow. Overflow shows a dot when this chat overrides something global. Tapping the title opens a card with the title, an eye (preview) and a pencil (rename), then persona name and model name with its id. The card closes on tap away.
- **Surfaces:** `apps/mobile/app/chat.tsx` (path exists). The bubble component under `apps/mobile/features/transcript/` was not opened; which file draws the header is unverified.
- **Already exists:** File 04 says there is no title card with persona and model, and no Chat | Voice pill. Unverified.
- **Check:** `pnpm test:transcript` plus a thread test that the card shows persona and model for a fixture chat.
- **Out of scope:** The face crop editor (Cut 2). The dot’s settings sheets (Cuts 4 and 5) are only navigation targets if those screens already exist.
- **Open question:** none.

## Voice pill without the call

- **Behavior:** The pill is visible. **Chat** is the thread. **Voice** does not open the call, the setup sheet, or a new listening screen in this cut.
- **Surfaces:** thread header. `apps/mobile/features/voice/screen.tsx` exists and may be the temporary destination.
- **Already exists:** File 04 says the Voice pill is the call and that file 08 owns the loop. Cut 1’s success excludes the call loop, so this cut only reserves the control.
- **Check:** A thread test asserts Voice does not mount the call screen.
- **Out of scope:** Setup sheet and call loop (Cut 3).
- **Open question:** none.

## Connection failed

- **Behavior:** A red banner says **Connection failed**, with **Show details** and dismiss. Details show the host, port, and path that failed, with **Copy** and **Dismiss**. Copy puts that text on the clipboard. Dismiss closes the dialog and leaves the banner until the banner is dismissed or the next send works.
- **Surfaces:** thread. The paste affordance names this app, not the reference app.
- **Already exists:** File 04 says there is no connection banner of this specificity. Unverified.
- **Check:** A thread test with a dead fixture host shows the banner, copies the host and port, and keeps the banner after the dialog closes.
- **Out of scope:** Inventing a server address. Use the configured endpoint.
- **Open question:** none.

## Local network banner

- **Behavior:** When the failure is local-network permission, an orange banner offers **Open App Settings** and lands on this app’s system settings. The sentence does not say “LM Mini”.
- **Surfaces:** thread; the platform settings link.
- **Already exists:** Not claimed as present. Unverified.
- **Check:** A thread test on a fixture permission denial exposes the action. A device tap is T159A and is not required to finish the fixture check.
- **Out of scope:** A custom settings page that pretends to be iOS Settings.
- **Open question:** none.

## Model name on assistant messages

- **Behavior:** Each assistant message shows the model that wrote it, under the bubble, truncated when it is long. User bubbles stay on the right with a person avatar and a timestamp, and do not gain copy or speak.
- **Surfaces:** transcript.
- **Already exists:** File 04 says the model name is missing on the message. Unverified.
- **Check:** `pnpm test:transcript` asserts the fixture model id is visible on the assistant row only.
- **Out of scope:** Changing which model is selected (Cut 6).
- **Open question:** none.

## Edit, delete, copy, speak, regenerate

- **Behavior:** Assistant actions are copy, speak, regenerate, and delete. User actions are edit and delete. Edit is a dialog with **Cancel** and **Save**; Save writes in place; phone return inserts a newline. Delete asks “Are you sure you want to delete this message?” and **Cancel** leaves it. Speak uses the read-aloud path that already exists.
- **Surfaces:** transcript and composer. `apps/mobile/features/voice/read-aloud.ts` exists.
- **Already exists:** File 04 says the transcript already copies, stops, and speaks, and that edit and delete should be confirmed before building duplicates. Which of those actions already render is unverified.
- **Check:** `pnpm test:transcript` covers save-in-place, cancel-on-delete, copy, and regenerate replacing the assistant text. Speak asserts it calls the existing read-aloud entry.
- **Out of scope:** Branch on either row, and pagination dots (Cut 4).
- **Open question:** none.

## Attach and transcribe

- **Behavior:** The paperclip opens **Attach File** with Photo Library, Take Photo, Image from Files (caption that a vision-capable model is required), Documents (the types file 04 lists), and Transcribe audio. Transcribe stays disabled until a file is chosen, then inserts text into the composer. **Include timestamps** offers Phrases or Words. Language can stay Auto-detect.
- **Surfaces:** `apps/mobile/features/composer/`. Attach tests already have `pnpm test:attachments` and `pnpm test:composer`.
- **Already exists:** File 04 says the composer attaches and dictates. The sheet with these rows is the gap. Unverified.
- **Check:** `pnpm test:composer` and `pnpm test:attachments` for the sheet rows, the disabled button, and text landing in the composer.
- **Out of scope:** The accuracy ladder and transcript library (Cut 3). Camera and photo-library permission on a device is later proof.
- **Open question:** none.

## Export

- **Behavior:** Overflow **Export & Share** offers PDF, TXT, Markdown, JSON, and Obsidian-friendly markdown for this chat. Markdown, JSON, and Obsidian are ordinary formats. Obsidian means a vault-friendly file (title, folder, message breaks), not a live plugin.
- **Surfaces:** thread overflow. `pnpm test:transcript-rich` if the markdown writer changes.
- **Already exists:** File 04 says the five-format sheet is absent. Unverified.
- **Check:** A transcript test exports one fixture chat to each of the five and reads the markdown and JSON back.
- **Out of scope:** Export-all ZIP (Cut 7).
- **Open question:** none.

## Tool pills

- **Behavior:** A chevron opens pills for the tools this turn will actually use. A Search pill does not claim search will run when web search and SearXNG are off; it says what to turn on. Code follows the same rule for the sandbox.
- **Surfaces:** thread, reading `apps/mobile/features/tool-settings/` (screen exists).
- **Already exists:** File 11 says tool settings exist. Whether the thread already shows pills is unverified.
- **Check:** A thread test with search disabled shows the explanation and does not send a search. The full tools page is not built here.
- **Out of scope:** The tools screen itself (Cut 7). Think / Search / Code badges that sell a subscription.
- **Open question:** none.

## Overflow doors and support

- **Behavior:** Thread overflow includes Chat Settings, Appearance, Settings, Quick Support, and Export & Share. Quick Support opens the same support destination as settings. It does not create a second help desk. Chat Settings and Appearance navigate to the screens that exist today.
- **Surfaces:** thread overflow; settings support row, which file 06 lists and file 11 says must not become the public board.
- **Already exists:** File 04 says chat settings and appearance exist as screens, not as this overflow. Unverified.
- **Check:** A thread test records the destination of Quick Support and asserts it matches the settings support action.
- **Out of scope:** Rebuilding those screens (Cuts 4 and 5). The anniversary sheet in file 04 is not built.
- **Open question:** The Quick Support menu item itself was not opened. File 04 already chooses “same support destination.” Do not invent a new form.

## List overflow that waits

- **Behavior:** The home overflow in this cut is Search, Select, and New Group Chat.
- **Surfaces:** history overflow.
- **Already exists:** File 01 lists Arena mode in that menu. File 10 says Arena has no screen.
- **Check:** The history test’s overflow snapshot has no Arena row.
- **Out of scope:** Arena mode, added in Cut 8 when the screen exists.
- **Open question:** none.
