# What to build first

This is the order that closes the felt gap. It is not a new phase ledger. When implementation starts, each cut should still land as real work against the existing plan rules: one behavior, a check that matches it, and no paywall added along the way.

The sentence to test every cut against: **after this, does the app feel more like a companion they already use, and less like a studio they have to operate?**

## Do not build

- Any price, subscription, restore-purchases flow, FREE badge, or “Pro adds 21 features” pitch. Anniversary stats, if they ever exist, do not sell.
- Their account wall. Guest is a normal way to use the app.
- A public feature-request forum with votes, comments, admin replies, and a quota. A private feedback form is enough.
- A community theme or voice marketplace as a requirement for the look and the voice to feel finished. Ship the built-in themes, the creator, and the voice packs.
- A cloned `lmmini://` scheme or their product name in system strings.
- The adult roleplay from the capture, as sample prompts, previews, or tests.

## Cut 1 — Home and the thread tell the truth

Files 01 and 04, minus branching and compact if they need the parameter work first. Those two can follow in cut 4. Cut 1 still includes:

- Chats / Groups, the empty group state, the Chat and Group fabs, the persona strip.
- Search and Select on the list, with the keyboard dismissed in Select.
- The thread header: face, Chat | Voice, overflow, title card with persona and model.
- Connection failed, the details dialog, copy, and the local-network banner that opens this app’s settings.
- Model name under assistant messages.
- Message edit, delete confirmation, copy, speak, regenerate.
- Attach sheet and the transcribe sheet.
- Export PDF, TXT, Markdown, JSON, Obsidian.

**Felt experience.** They open the app and see their people, then a thread that admits when the computer cannot be reached.

**Success.** The criteria in files 01 and 04 that do not depend on compact, branch, or the call loop.

## Cut 2 — A persona is a place, and a group is a room

Files 02 and 10 for the stage and the group screen. Expressions can be a grid of missing cells in this cut, with import and face-crop. Generate-from-one-picture waits for image backends (cut 6) if the image server is not ready. The grid and the crop should not wait.

- Stage, read more, message this persona, editor fields, accent swatches, preferred model, first message.
- Face crop with bubble preview.
- Expression grid at 0 of 28, names confirmed before they ship, import sprites, outfits and scene as pictures they supply.
- Group screen in the reference’s words, Start locked until two, save-memory unload, the switches that the turn planner already knows.

**Felt experience.** Mini has a face, and a group is “these people, talking this way.”

**Success.** File 02’s criteria except generated expressions. File 10’s group criteria.

## Cut 3 — Voice you can stay in

File 08, and the call screen from file 04.

- How I speak, packs with the shared Kokoro note, test at the current speed.
- Recognition language separate from the speaking voice.
- Whisper versus system recognizer, the accuracy ladder, and the help dialog.
- Auto-send, continuous conversation, pause, listening limit.
- The call screen and the setup sheet.

**Felt experience.** They can put the phone down and keep talking, and they know which ear and which mouth the app is using.

**Success.** File 08’s criteria.

## Cut 4 — Inheritance, context, and branching

Files 05 (chat settings rows) and 07, plus branch and compact from file 04.

- Per-knob overrides that show the inherited value. Reset all.
- Parameters with the how-params sheet and the guide.
- Stop, roll, cut middle, and compact-to-a-summary.
- Branch from a message, original kept, dots to switch.

**Felt experience.** They can see whose number they are changing, and a full window is a choice they already made rather than a failure.

**Success.** Files 05 (the chat-settings half) and 07, and the branch and compact criteria in file 04.

## Cut 5 — Look, pictures, and per-chat appearance

File 05’s appearance, themes, and pictures.

- One appearance scroll: theme, low battery’s three behaviors, glass, wallpaper and dim, pictures, follow-replies, suggestions, composer style, enter key.
- Default and Messenger. Creator with seed color, bubble styles, fonts, icon slots, and a preview.
- Per-chat wallpaper, avatars, font, and the four colors.
- Sprite layout and outfit ask-first. Create-missing-expressions stays off until cut 6.

**Felt experience.** The house has a look. One chat can look like itself. Low battery does what it claims.

**Success.** File 05’s appearance criteria. Community browse is explicitly not part of this cut.

## Cut 6 — Models, servers, and images

Files 06 and 09.

- Settings root in the reference’s order, Advanced hiding the rare knobs, no store section.
- Server rows, test, the six local backends plus the cloud kinds we already have, GGUF versus MLX, unload.
- Family catalog, RAM warning, Apple Intelligence where it exists, Hugging Face browse and paste, GGUF and MLX import.
- Image master switch, backends, test, expression templates, A1111 defaults, gallery, on-device Core ML on iOS only.
- Then enable generate-on-the-expression-grid, and create-missing-expressions while chatting, both still optional.

**Felt experience.** They can tell which computer is selected, whether a model fits, and whether an image button will hit a server they tested.

**Success.** Files 06 and 09.

## Cut 7 — The promises that are already half true

File 11, except the pieces cut 6 already covered (tools entry can ship here).

- About you, distinct from memories. App lock without a gate. Storage. Export all and LM Studio import.
- Tools page: web search, SearXNG URL, integrated versus ephemeral MCP, unlimited with a working Stop, structured output, shared reasoning control.
- On-device analytics chart, not an account.
- Pairing row that opens pairing, with the diagram’s three honest states.

**Felt experience.** They know what is sent every time, what is remembered, what fills the phone, and what the model is allowed to do.

**Success.** File 11’s criteria for these rows.

## Cut 8 — iOS edges, then arena

Widgets, Watch switches, Shortcuts and the URL scheme, Live Activity. Then Arena (file 10).

These are real, and they are how the reference spills out of the app icon. They are not why the in-app chat feels different. Arena is delightful and it is not the daily door.

**Success.** File 11’s iOS criteria, and file 10’s arena criteria.

## Gaps that are wording, not new machinery

Worth doing inside the cuts above, because the engine is ahead of the label:

- Group modes already include round-robin, mentions, and reply-to-user-only. The setup screen should use the reference’s sentences.
- Chat settings already say chat overrides win. The screen should show that per knob.
- Voice packs and Whisper already exist. The screens should explain shared downloads and model size in the reference’s words.
- App lock already exists. It should not sit behind a purchase.

## Open questions the screenshots do not answer

These stay open on purpose. Do not fill them with guesses while implementing.

- The sixteen expression names below the fold. Confirm before showing labels. Twelve names are in file 02.
- The tail of the “face and pose” template sentence, which is cut off at “in the”.
- The overflow menus on the lock rail and on a saved prompt, which were never opened.
- The rest of the add-server sheet below Unsloth. Cloud kinds should be ours, not a guess at theirs.
- The full recognition-language list below German.
- What Full suite asks, and how long it takes. Quick is defined. Full is not.
- Whether “reply at the same time” streams only the seats selected for this round, or every seat. File 10 chooses the seats that should answer. Revisit only if a real room shows otherwise.
- Idle TTL’s choices besides “LM Studio default (60 min).” The row exists; the menu was not opened.

## How to know the plan itself is stale

Re-open the screenshots only if a later capture disagrees with a file here, or if an open question above is being implemented. A new reference version is a new capture, not an edit buried in these files. The September public inventory at `docs/lm-mini-features.md` remains the doc-derived catalog. This folder is the phone-derived one, from 1.10.13 build 177, and it wins when they disagree about what the screen shows.
