# Cut 4 — Inheritance, context, and branching

State: **implemented**. Not a ledger card. Do not mint a task ID.

Source: [12-priority.md](../12-priority.md) Cut 4, the chat-settings half of [05-overrides-and-appearance.md](../05-overrides-and-appearance.md), [07-parameters.md](../07-parameters.md), and branch plus compact in [04-chat-thread.md](../04-chat-thread.md).

Depends on: Cut 1’s thread, so branch, compact, and the context bar have a transcript. Do not start Cut 5 in the same step. Appearance rows in file 05 are Cut 5 even though they share a file.

Deferred proof: T159F for context and parameter precedence.

Owned paths: `apps/mobile/features/chat-settings/screen.tsx` (exists), a parameters screen reached from settings (file 06 names the row; the screen file was not opened and may not exist as its own route), transcript branch and compact. `pnpm test:chat-settings`, `pnpm test:parameters`, and `pnpm test:context` are the existing script names.

## Inheritance rows

- **Behavior:** Chat settings is a list of per-knob toggles: model, persona (saved circles plus custom), reasoning, temperature, max tokens, top P, top K, min P, repeat penalty, context length, and tool calling. Off prints the inherited value and where it came from when that place is not global. On stores a value for this chat. **Reset All** clears them. **Cancel** drops the draft. **Save** commits. Custom persona text belongs to this chat until they explicitly save it to the library.
- **Surfaces:** `apps/mobile/features/chat-settings/screen.tsx`.
- **Already exists:** File 05 says one form already explains that chat overrides win, and that it is not a row of inheritance toggles. Unverified.
- **Check:** `pnpm test:chat-settings`. With every toggle off, the rows show the global numbers and Save changes nothing. Temperature on at 0.9 affects only that chat. Reset All removes it.
- **Out of scope:** The appearance sheet. A paywall on per-chat overrides.
- **Open question:** none. Do not copy the active-prompt quotation from the capture. It is user-authored.

## Persona circles

- **Behavior:** The persona control is segmented Saved | Custom, then circles for saved prompts. Selecting one for this chat does not change which prompt is active for new chats.
- **Surfaces:** chat settings, reading the library file 03 describes. The library plan is [surface-03-prompts.md](surface-03-prompts.md). If that library does not exist yet, the circles list the personas the app already stores.
- **Already exists:** Personas exist. A circle row is not claimed. Unverified.
- **Check:** A chat-settings test selects one persona for the fixture chat and asserts the library’s active id is unchanged.
- **Out of scope:** Building the whole prompt library inside this cut.
- **Open question:** none.

## Parameters screen

- **Behavior:** One screen with Global and the selected model as tabs. Persona custom params stay on the persona. Every knob in file 07 is present, with its help sentence: reasoning Off / Low / Medium / High / On, max output tokens, context length with both a short label and the slider value, the context-full policy, temperature, top P, top K, min P, repeat penalty, frequency penalty, presence penalty, eval batch, num experts Auto, flash attention, KV offload, resize images, and keep-thinking default off. **Use Global params** clears a model preset. Changing context uses the existing help sentence about memory. Do not add a second warning.
- **Surfaces:** a parameters screen linked from settings. Package tests: `pnpm test:parameters`.
- **Already exists:** File 07 says chat settings collect sampling numbers and that this screen does not exist. Unverified.
- **Check:** `pnpm test:parameters`. Global temperature and the selected model’s temperature can differ. Use Global params makes the model tab match Global. A persona custom preset applies only while that persona is active. Max tokens accepts 5120 from a numeric field.
- **Out of scope:** The “Param presets is a Pro feature” sheet. Do not pick a single temperature to “fix” 0.05 versus 0.5. The UI shows which layer the number comes from.
- **Open question:** none.

## How params apply

- **Behavior:** An info sheet states the order file 07 states: chat overrides sit on top, then persona custom params while that persona is active, then the selected model’s preset, then global. The quick guide repeats the knob sentences, including keep-thinking.
- **Surfaces:** the parameters screen.
- **Already exists:** Not claimed as a sheet. Unverified.
- **Check:** A parameters test opens the sheet and finds the four layers in that order.
- **Out of scope:** A second copy of the numbers that can drift from the form.
- **Open question:** none.

## Stop, roll, cut middle

- **Behavior:** When the next send does not fit: **Stop** shows an error and does not send. **Roll** drops the oldest turns, keeps the system prompt and the latest exchange, and tells them once. **Cut middle** keeps the opening and the latest turns, drops the middle, and tells them once.
- **Surfaces:** parameters policy, applied on send. `pnpm test:context`.
- **Already exists:** File 07 says the policy screen does not exist. Unverified.
- **Check:** `pnpm test:context` for all three policies against a fixture that is over the limit. The transcript shows the omission once for roll and cut.
- **Out of scope:** Compact’s summary. That is the next behavior, and it is manual on the thread as well as a 90% target.
- **Open question:** none. File 07 labels roll and cut middle as definitions, not as sentences copied from the capture.

## Compact

- **Behavior:** The context bar shows the token count and percent. Over 100% it is visibly hot. **Compact** is quiet when the bar is not over full, and available when it is. It rewrites history into a summary aimed at 90% of the loaded context, shows the continuation marker from file 04, and keeps that summary if the server session is lost. The next reply still answers. The marker is visible, not a hidden splice.
- **Surfaces:** thread context bar; context package.
- **Already exists:** File 04 says compact-as-summary does not exist, and that the composer’s “compact” is layout density. File 07 repeats that. Unverified.
- **Check:** `pnpm test:context` produces a summary the next request includes, plus the visible marker. A lost-session fixture still sends the summary.
- **Out of scope:** A purchase badge on Compact. Inventing the marker’s wording beyond the sentence file 04 records.
- **Open question:** none.

## Image resize note

- **Behavior:** When resize-images is on and a photo exceeds the 512-token physical batch, the app shrinks it and the thread says it was shrunk.
- **Surfaces:** parameters flag and the attachment path. `pnpm test:attachments`.
- **Already exists:** File 07 says the sentence is cut at the end of the guide and then states the behavior: measure, shrink, stay under the batch. Unverified.
- **Check:** An attachments test with resize on records a shrink note. Resize off leaves the photo alone.
- **Out of scope:** A second scolding about VRAM.
- **Open question:** none. Do not extend the cut-off guide sentence with new instructions.

## Branch

- **Behavior:** Branch from a message keeps the original, adds a sibling, and dots on that message switch which sibling is on screen. Nothing is deleted by branching. The branch control is on user and assistant messages. It is not a purchase.
- **Surfaces:** transcript.
- **Already exists:** File 04 says there is no conversation-branch surface. Unverified.
- **Check:** `pnpm test:transcript` branches one fixture message, keeps the original text, and switches the visible sibling with the dots.
- **Out of scope:** The reference’s branch paywall sheet. Sample trip copy from the capture is an illustration in file 04, not seed content.
- **Open question:** none.

## Reasoning and keep-thinking

- **Behavior:** Reasoning On with keep-thinking off does not send the trace as context. The reply may still be slower. The tools screen’s reasoning control, when Cut 7 builds it, is this same value.
- **Surfaces:** parameters. Cut 7 must read it, not create a second store.
- **Already exists:** File 07 says the control is in the guide and not given its own row in the form shots, and tells the builder to ship it next to Reasoning. Unverified.
- **Check:** `pnpm test:parameters` asserts the outgoing context omits the trace when the flag is off and includes it when on.
- **Out of scope:** A separate reasoning product.
- **Open question:** none.
