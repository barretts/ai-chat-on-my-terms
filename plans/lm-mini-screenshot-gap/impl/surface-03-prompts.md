# Prompt library — not a numbered cut

State: **implemented**. Not a ledger card. Do not mint a task ID.

Source: [03-prompts.md](../03-prompts.md). [12-priority.md](../12-priority.md) does not assign this surface to a cut. This file plans it so the behavior is not lost. It does not insert a Cut 9, and it does not authorize building the library inside Cut 1 or Cut 2.

A build of this surface waits until the user asks for it by name. Cut order in file 12 is unchanged.

Deferred proof: T159B, because this is the persona and prompt library.

Owned paths: `apps/mobile/features/personas/screen.tsx` and `apps/mobile/features/persona-generator/screen.tsx`. Both exist. `pnpm test:personas` and the persona-generator tests under `pnpm test:personas-avatars` (that script runs `apps/mobile/features/personas`).

## One library

- **Behavior:** Personas and faceless prompts are one list titled **Personas and System Prompts**. Each entry is a prompt. Persona mode adds the stage from Cut 2. Binding adds “only these models”; unbound shows **All models**. One radio is active. New solo chats start with it. **Default Prompt / No prompt set** means new chats have no system prompt until a chat or persona override says otherwise.
- **Surfaces:** personas screen.
- **Already exists:** File 03 says personas and the generator exist, and that there is not one library with a single active radio, a default of “no prompt,” model-binding badges, and the six template chips. Unverified.
- **Check:** `pnpm test:personas`. Saving a faceless prompt, marking it active, and starting a chat shows that prompt in the chat’s persona override. Unbound entries say All models. Binding to one model hides the entry from a chat on another model and says so on the badge.
- **Out of scope:** A second copy of the same words when persona mode is turned on later. The same entry grows a face.
- **Open question:** none for the library itself.

## Create and the six chips

- **Behavior:** Plus opens **New Prompt or Persona** with name, system prompt, optional first message, persona mode off, and bind-to-models off. The chips are Code Assistant, Creative Writer, Concise Expert, Researcher, Tutor, and Technical Writer. A chip fills empty fields and stays editable. It does not overwrite text they have already typed unless they tap the chip on purpose.
- **Surfaces:** the new-prompt form on the personas screen.
- **Already exists:** Not claimed as this form. Unverified.
- **Check:** A persona test taps a chip on an empty form and again after the person has typed, and only the empty form changes.
- **Out of scope:** Treating the chips as a store, or seeding them with capture roleplay.
- **Open question:** none. The six names are visible in file 03.

## Preview, edit, and the unseen overflow

- **Behavior:** Eye previews without activating. Pencil edits. The radio activates.
- **Surfaces:** the list.
- **Already exists:** File 03 says the overflow was not opened. It also suggests duplicate, delete, and export as ordinary list actions. File 12 says not to fill that menu with guesses.
- **Check:** A persona test covers eye, pencil, and the radio only.
- **Out of scope:** Shipping duplicate, delete, or export as if they were on the screenshot.
- **Open question:** The saved-prompt overflow was never opened. Do not add menu items for it. Delete and archive, if they already exist on the persona row, can stay. Do not add new ones to match an unseen menu.

## Download icon

- **Behavior:** The header download icon is not given a file format.
- **Surfaces:** the list header.
- **Already exists:** File 03 says the icon was not opened, and that the file shape is specified when the action is built.
- **Check:** None until a format is chosen. The icon stays absent rather than importing a guessed file.
- **Out of scope:** Inventing a prompt-file schema.
- **Open question:** This is the same class as an unopened control. File 12’s list does not name it separately. It still blocks the importer.

## Generator

- **Behavior:** The sparkle opens a modal: a description, the loaded model’s name, a Thinking toggle, **Surprise me**, **Generate**, and **Cancel**. Status is visible while it runs. Surprise me fills a description they can still edit. Generate writes a draft into the editor. Cancel does not create a row. The draft does not become active by itself.
- **Surfaces:** `apps/mobile/features/persona-generator/screen.tsx`.
- **Already exists:** File 03 says the generator’s reply is applied to the open persona as a draft, and that it does not land as a new row they can edit before it joins the list. Unverified.
- **Check:** A generator test cancels without a new row, and a completed generate opens the editor with the draft inactive.
- **Out of scope:** The placeholder “a witty pirate captain who teaches history” as required sample copy. It may be the field placeholder because file 03 quotes it as the field’s placeholder. It is not a saved persona.
- **Open question:** none.

## Active text

- **Behavior:** The active prompt’s text is whatever the person saved. The product does not police the topic.
- **Surfaces:** the library and the new-chat path.
- **Already exists:** File 03 says any saved text can be active, including text the product would never suggest. The capture’s active body is not transcribed and is not sample copy.
- **Check:** A persona test marks a fixture string active and finds that string, not a built-in template, on the new chat.
- **Out of scope:** Shipping or quoting the capture’s active prompt.
- **Open question:** none.
