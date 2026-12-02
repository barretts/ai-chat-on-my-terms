# Cut 8 — iOS edges, then Arena

State: **implemented**. Full suite prompts and duration are still blocked. Device proof was not run. Not a ledger card. Do not mint a task ID.

Source: [12-priority.md](../12-priority.md) Cut 8, the platform half of [11-data-tools-platform.md](../11-data-tools-platform.md), and the Arena half of [10-groups-and-arena.md](../10-groups-and-arena.md).

Depends on: Cut 1’s home overflow, so Arena has a door, and Cut 6’s model list, so a lane can pick a downloaded or connected model. Widgets and Shortcuts can be built before Arena. Do not fold Arena into the widget step. File 12 says Arena is last.

Deferred proof: T159D for Shortcuts, T159C if voice shortcuts need a device, T159G for Arena. Browser tests cannot prove a watch, a widget snapshot on a home screen, or a Dynamic Island.

Owned paths: `apps/mobile/features/widgets-ios/snapshot-publisher.ts` (exists), a widget settings screen that does not exist in the capture’s form (file 11 says there is no widget prompt editor), Watch switches, a Shortcuts catalog, Live Activity, and an Arena screen. `packages/arena/engine/` exists. `arena_sessions` is a table in schema and is referenced from chat lifecycle. File 10 says there is no Arena screen. That screen claim is unverified; the table’s presence was confirmed by search, not by reading its rows.

## Widgets

- **Behavior:** A settings page edits two prompts that share one shape: a background prompt on a schedule, and a news topic prompt with refresh. The widget shows the latest result, never the prompt text as the result. If the platform cannot run in the background, the page says the widget updates when the app is opened, and it does not pretend a timer ran. No upgrade copy.
- **Surfaces:** widget settings, writing through `snapshot-publisher.ts`.
- **Already exists:** File 11 says snapshot publishing exists and the prompt editor does not. Unverified.
- **Check:** A widget test saves a prompt, publishes a fixture result, and asserts the snapshot payload has the result and not the prompt. Background execution is pending on a device, not passed by this test.
- **Out of scope:** Two different products for news and background. A Pro gate.
- **Open question:** none.

## Watch switches

- **Behavior:** Two switches only: show personas, and assistant bubbles versus full width. They apply the next time the phone reaches the watch. Off removes the persona row. Off bubbles lets replies use the watch width.
- **Surfaces:** a Watch settings screen. No watch client is designed from this file.
- **Already exists:** File 11 says there are no Watch switches. Unverified.
- **Check:** A settings test persists both booleans. A watch UI is out of this test.
- **Out of scope:** A watch app layout, complications, or a third switch.
- **Open question:** none.

## Shortcuts and the URL scheme

- **Behavior:** One URL scheme owned by this app. It is not `lmmini://`. Paths and query names stay the ones file 11 lists: `/search`, `/voice`, `/ask`, `/summarize`, `/translate`, `/news`. Sample titles use this app’s name. `speak` defaults on for search only where the card says default. `style=tweet` means a short length, not a network. `/ask` with `onDevice=1` uses a local model. `speak=1` reads the answer. The result is on the clipboard. On-device ask may open the app briefly. LAN and cloud can answer without leaving Siri. Siri search does nothing stealthy when search is unconfigured; it says to turn search on. The sample actions are Ask, Start Voice Chat, Search, Summarize, Translate, and Generate News Brief.
- **Surfaces:** an iOS shortcuts catalog and the URL handler. The scheme string is a product choice recorded in the handler, not copied from the reference.
- **Already exists:** File 11 says there is no Shortcuts catalog. Unverified.
- **Check:** A URL-handler test for `/ask` with `onDevice=1` and `speak=1` selects a local fixture and copies the answer. A search URL with search disabled returns the turn-on message and does not call a provider.
- **Out of scope:** `lmmini://`. The reference product name in the sample titles. A store purchase for news refresh.
- **Open question:** none. The scheme name is not in the screenshots. Pick one unused by this app and use it everywhere in the samples. Do not invent extra paths.

## Live Activity

- **Behavior:** The Advanced row from file 06, default off. When on, iOS keeps generating in the background and shows a lock-screen activity. Android and desktop do not fake a Dynamic Island. They keep generating when backgrounded and notify when the answer is ready, if the row is on.
- **Surfaces:** advanced settings and the generation lifecycle. `pnpm test:generation-lifecycle-ios` exists.
- **Already exists:** File 11 says Live Activity is not in the mobile feature list. Unverified.
- **Check:** `pnpm test:generation-lifecycle-ios` for “continues after background” against a fake. The lock-screen UI is device proof, not this smoke.
- **Out of scope:** Drawing a Dynamic Island on Android or desktop. Defaulting the row on.
- **Open question:** none.

## Arena screen

- **Behavior:** Home overflow gains **Arena mode** only when this screen exists. The screen matches file 10: lanes, **Suggest phone + desktop**, speed race versus your prompt, Quick (~1 min) versus Full suite, a device fit line that mentions RAM and a rough comfortable size, and **Start** disabled until two lanes have a runnable model. Chips fill the prompt with the four sentences file 10 records. The button reads **Start compare** in prompt mode and **Start quick race** in speed mode. Add model lists this phone’s downloads and every connected backend, not a hard-coded pair. History keeps who ran, the prompt, tokens per second, time to first token, and the answers. Info sheet is the three steps file 10 transcribes.
- **Surfaces:** a new Arena screen under the mobile features, using `packages/arena/engine/`. The home overflow change is the Cut 1 list, edited in this cut only to add the row.
- **Already exists:** The `arena_sessions` table and `packages/arena/engine/` exist. File 10 says there is no screen. The engine’s behavior was not re-read. Unverified.
- **Check:** `pnpm test:arena` for the engine, plus a screen test that starts a compare with two fixture models and shows both answers, tokens per second, and time to first word. Suggest fills two lanes when both fixtures exist and names the missing side when one does not.
- **Out of scope:** Sharing. That is the next behavior. Quick’s four chip sentences are the ones file 10 wrote out. Do not add chips.
- **Open question:** Full suite’s prompts and duration are not defined. The control may be visible and disabled, with no invented questions and no invented duration. Quick is the ~1 minute race and is not blocked.

## Arena sharing

- **Behavior:** The Cut 6 switch stays off unless they opt in. Opt-in sends device class, model name, and speed. It does not send the prompt or the answer. A race never requires sharing.
- **Surfaces:** the Advanced switch and the Arena finish path.
- **Already exists:** The switch is planned in Cut 6 as inert. Unverified.
- **Check:** An Arena test with the switch off performs no outbound share call. With it on, the payload fixture has class, model, and speed only.
- **Out of scope:** Sending the prompt or the answer “for context.”
- **Open question:** none.
