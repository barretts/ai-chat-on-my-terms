# Cut 2 — A persona is a place, and a group is a room

State: **implemented** for the persona stage, editor, crop, expression grid, memory door, group-setup wording, and the turns planner. A stage send now inserts a set first message as a visible assistant row, and the thread header uses the cropped circle from readHeaderFace when a crop is stored. The preserved group driver still does not run mention-only turns, simultaneous replies, or save-memory unloading. Not a ledger card. Do not mint a task ID.

Source: [12-priority.md](../12-priority.md) Cut 2, [02-persona-stage.md](../02-persona-stage.md), the group half of [10-groups-and-arena.md](../10-groups-and-arena.md).

Depends on: Cut 1’s list and thread, so “Message this persona” has a thread to open. Do not start Cut 3 in the same step.

Deferred proof: T159B for personas and group modes on a device.

Owned paths: `apps/mobile/features/personas/screen.tsx`, `apps/mobile/features/persona-generator/screen.tsx` only if the editor already lives there, `apps/mobile/features/memory/screen.tsx` for the persona memory door, `apps/mobile/features/group-setup/screen.tsx`, `packages/groups/turns/src/index.ts`. All four paths exist. Do not edit the three preserved group-composition files. If a behavior only lives there, leave it unbuilt and say so.

## Stage card

- **Behavior:** A persona with a picture opens on a stage: photo, name, prompt, color chip, voice chip, and a composer whose placeholder is **Message this persona…**. Sending opens a thread bound to that persona, with that face in the header.
- **Surfaces:** personas screen.
- **Already exists:** File 02 says the editor has a prompt, voice id, accent, and model binding, and that opening a persona opens a form. There is no stage and no composer on the card. Unverified.
- **Check:** `pnpm test:personas` and `pnpm test:personas-avatars`. A fixture persona with a picture shows the card fields and the send action routes to a chat bound to that id.
- **Out of scope:** Generating the picture (Cut 6).
- **Open question:** none.

## Read more

- **Behavior:** **Read more** and **Show less** expand the prompt on the same card. They do not navigate away.
- **Surfaces:** stage card.
- **Already exists:** Not claimed. Unverified.
- **Check:** A persona test toggles both labels and stays on the card.
- **Out of scope:** A separate prompt reader.
- **Open question:** none.

## Editor

- **Behavior:** Pencil opens the editor. Fields match file 02: name, prompt, optional first message, persona mode, avatar, accent swatches plus custom, expressions row, preferred model, voice provider, voice, speed that can follow global, and a ComfyUI workflow override. Placeholders on that workflow box are only the ones file 02 says were written on screen: `%PROMPT%`, `%LORA%`, `%LORA_WEIGHT%`. The longer public-guide set stays in file 09 as a note, not as extra boxes.
- **Surfaces:** personas screen. Voice sheets stay the ones Cut 3 owns; this cut only stores the selection.
- **Already exists:** File 02 lists prompt, voice id, accent, and preferred model as present, and first message, persona-mode subtitle, expression row, and workflow override as absent. Unverified.
- **Check:** A persona test round-trips each field. “None (use any)” leaves the chat’s current model. A chosen model is the one offered for that seat in a group.
- **Out of scope:** Building the ComfyUI runner (Cut 6). The override is stored and applied only when that backend is already active.
- **Open question:** none for these fields. Do not invent an Adam voice id; file 08 says the on-screen name is enough.

## First message

- **Behavior:** When a first message is set, a new chat with this persona shows it as an assistant message. It is not a hidden prefix.
- **Surfaces:** persona editor and the new-chat path.
- **Already exists:** File 02 says the field is absent on this screen. Unverified.
- **Check:** A persona test creates a chat and finds the sentence in the transcript as an assistant row.
- **Out of scope:** Writing a sample first message. The capture’s field is empty.
- **Open question:** none.

## Face crop

- **Behavior:** Pinch and drag frame a circle, with a live bubble preview. **Done** writes that circle onto the chat avatar. They can redo the crop.
- **Surfaces:** personas screen. `apps/mobile/features/personas/avatar.ts` exists.
- **Already exists:** File 02 says there is no face-crop for the bubble. Unverified.
- **Check:** `pnpm test:personas-avatars` stores the crop and the thread header reads it back.
- **Out of scope:** A second avatar upload that replaces this crop.
- **Open question:** none.

## Expression grid without generated art

- **Behavior:** The grid shows **0 of 28** missing cells. The twelve names in file 02 are the only labels that ship now: admiration, amusement, anger, annoyance, approval, caring, confusion, curiosity, desire, disappointment, disapproval, disgust. Import sprites attaches pictures to those moods. A new outfit and a scene are pictures the person supplies. A persona with neither still chats. Generate-from-the-current-picture waits for Cut 6.
- **Surfaces:** personas screen.
- **Already exists:** File 02 says there is no expression grid, outfit, or scene. Unverified.
- **Check:** A persona test renders 0 of 28, shows only the twelve names, imports one sprite, and still opens a chat with no outfit.
- **Out of scope:** Generate, and the paywall sheet’s purchase buttons.
- **Open question:** The sixteen names below the fold. Do not label those cells. Leave them as unlabeled missing cells until the names are confirmed.

## Memory door and the lock rail

- **Behavior:** The memory icon opens that persona’s memories, including a way to keep them out of the shared pool once a single lock meaning is confirmed.
- **Surfaces:** `apps/mobile/features/memory/screen.tsx` (path exists). File 02 says memory facts can already be scoped to a persona.
- **Already exists:** Scoping is claimed by file 02. The stage icon is not. Unverified.
- **Check:** The memory test, `pnpm --filter @locallab/memory-extraction test` only if extraction changes; otherwise a memory-screen test that a persona-scoped fact is the one the icon opens.
- **Out of scope:** Inventing lock categories.
- **Open question:** The lock-rail overflow was never opened. Do not design that menu. The icon may open the existing scoped-memory screen. The rail’s extra locks stay off the card until one meaning is specified.

## Preferred model and voice on the card

- **Behavior:** The color and voice chips on the card match the editor. Voice speed “use global speed” follows the voice-settings slider. A persona voice is the one read-aloud uses for them when Cut 3’s call exists; this cut only saves Adam as a name, not an invented id.
- **Surfaces:** persona editor; voice settings are read, not rebuilt.
- **Already exists:** File 02 says a voice id and accent are stored. Unverified.
- **Check:** A persona test saves “use global speed” and a named voice, and does not write a guessed voice id.
- **Out of scope:** The pack list (Cut 3).
- **Open question:** none, provided the id string stays unread.

## Group room in the reference’s words

- **Behavior:** The new-group screen drops the Pro pill. **Start** stays disabled at fewer than two people, with “Add at least 2 to start” visible, and enables at two. The three cards are **Take turns**, **Talk when mentioned**, and **I choose who speaks**, with the sentences in file 10. Info sheet uses that file’s “How Group Chat works” copy and closes with **Got it**.
- **Surfaces:** `apps/mobile/features/group-setup/screen.tsx`. Wording may also change labels that `packages/groups/turns` already implements.
- **Already exists:** File 10 says the screen says Discussion, Independent, Round robin, Dice roll, Topic interest, Complete replies, and Live text, while the planner already has round-robin, mention detection, and reply-to-user-only. Both claims unverified. The turns package path exists.
- **Check:** `pnpm test:groups` and `pnpm test:group-features`. Start stays disabled at one seat and enables at two. Take turns runs seats in order for one message. Talk when mentioned lets a later seat jump in only when named. I choose who speaks with no @name asks them to name someone and does not run the room.
- **Out of scope:** Editing `group-driver.ts`, `group-driver.test.mts`, or `group-chat-route.tsx`. If a check can pass only by editing those files, stop and report that.
- **Open question:** none for the three sentences.

## More options

- **Behavior:** **Reply to you only**, **Reply at the same time**, and **Save memory on local models** are the more-options switches, with the sentences in file 10. Name and scene are optional and show in the room. Dice roll and topic interest stay under More so existing rooms still open. They are not the three primary cards.
- **Surfaces:** group-setup screen and `packages/groups/turns`.
- **Already exists:** File 10’s table says reply-to-user-only exists in the planner, live text is display rather than parallel speakers, and save-memory is not a room switch. Unverified.
- **Check:** `pnpm test:groups` for reply-to-you-only, and for “the seats that should answer stream together” if the turns package can express it without the preserved composition files. Save-memory asserts the previous local model is unloaded before the next load, in the package that already owns model leases. If that lease only exists in a preserved file, record the check as blocked and do not edit the file.
- **Out of scope:** Arena. Deleting dice-roll or topic-interest behavior that saved rooms use.
- **Open question:** “Reply at the same time” does not block this plan. File 10 already chooses the seats that should answer. Revisit only if a real room shows otherwise.

## Seat editor

- **Behavior:** Tapping a seated person opens provider and model, the same choice as a solo chat, plus the persona prompt when they are a persona. The + adds a persona or a direct model. Changing Mini’s model changes only that seat.
- **Surfaces:** group-setup screen.
- **Already exists:** File 10 says the capture never opens the editor, and tells the builder to make it that sheet. The sheet’s fields are specified. Unverified whether any editor exists.
- **Check:** A group-setup test changes one seat’s model and leaves the other seat’s model in place.
- **Out of scope:** A new provider type.
- **Open question:** none. The capture did not open it; the info sheet did specify the fields.
