# Prompts, the library, and the generator

Images: 0206, 0207, 0208, 0255.

A persona is a prompt with a face. A system prompt is a prompt without one. The reference keeps them in one list and lets one of them be **active**, which means new chats pick it up until the person chooses otherwise.

## New prompt (0206)

Title **New Prompt or Persona.** Fields:

- Prompt Name.
- System Prompt.
- First message, optional.
- **Persona Mode** off. Turning it on reveals the avatar, color, voice, and preferred model from file 02.
- **Bind to Specific Models** off. Subtitle: “Restrict this prompt to certain models. When unbound, it's available for all models.”
- **TEMPLATES** chips: Code Assistant, Creative Writer, Concise Expert, Researcher, Tutor, Technical Writer.

The chips fill the prompt. They are starters, not a store.

## The list (0207, 0255)

Title **Personas and System Prompts.** Header: a download icon and a sparkle (the generator). Intro: “Create and manage system prompts. Bind them to specific models or use them globally. Select one to make active.”

Rows:

- **Persona Generator**, opening 0208.
- **Default Prompt**, value “No prompt set,” with a pencil. This is the fallback when nothing is active.
- **SAVED PROMPTS**
  - **Mini**, with avatar, an eye (preview), a pencil, and an overflow. Badges: Persona, Adam, All models.
  - **Test**, radio on, labeled Active. Eye, pencil, overflow. Badge: All models. The body is user-authored adult roleplay. Do not quote it, do not ship it, do not treat it as sample copy. The fact that matters: any text the person wrote can be the active prompt, including text the product would never suggest.
  - **Eniqwern**, radio off. Preview begins with a project-instructions block (“Mandatory analysis and reasoning…”). Badge: All models.

A fab is **+**, the new-prompt form.

Eye previews without activating. The radio activates. Pencil edits. Overflow is not opened in the capture; give it duplicate, delete, and export, and confirm those by building them as ordinary list actions rather than inventing extra reference items.

Download in the header is not opened. The honest reading, next to “import chats” elsewhere, is bring in a prompt file. Specify the file shape when that action is built; the shot only shows the icon.

## Generator (0208)

Title area is a modal. Copy: “Describe who you want to chat with. Your loaded AI writes the prompt and picks a matching avatar.” Placeholder: “e.g. a witty pirate captain who teaches history.” A model chip shows the loaded model name (in the capture, a long Qwen file name). A **Thinking** toggle. Status line **Crafting persona…**. Buttons: **Cancel**, **Surprise me**, **Generate**.

Surprise me fills the description. Generate runs the loaded model. The result is a draft the person can edit before it joins the list. It does not become active by surprise.

## What this app already does

Personas and the generator exist. The generator is a form whose reply is applied to the open persona as a draft. There is not a single library that mixes faceless prompts and personas, with one active radio, a default of “no prompt,” model-binding badges, and the six template chips.

## Felt experience

They keep a shelf of ways the assistant should behave, pick one for new chats, and can still open a particular person when they want that person. Writing “a witty pirate” should come back as a draft with a face, while the chat they were in stays put.

## Friction

Prompt and persona are split across the product’s language even when the reference treats persona mode as a switch on the same object. There is no visible “this is the one new chats use.” Templates, if any, are not this row of chips.

## Human cost

They re-paste instructions, or they forget which persona was “the one,” because nothing on the shelf is marked active. Generate feels like editing the person they already have, rather than meeting someone new.

## The experience to build

- One library. Each entry is a prompt. Persona mode adds the stage. Binding adds “only these models”; unbound shows **All models**.
- One active entry, shown with the radio. New solo chats start with it. **Default Prompt / No prompt set** means new chats have no system prompt until a chat or persona override says otherwise.
- Eye previews. Pencil edits. Plus creates, with the six chips filling empty fields and remaining editable.
- Generator: description, the model that will write it, thinking on or off, Surprise me, Generate, Cancel. Status is visible while it runs. The draft lands in the editor, not straight into Active.
- The active prompt’s text is whatever the person saved. The product does not police the topic of a local prompt.

## Success criteria

- A person saves a faceless prompt, marks it active, starts a chat, and sees that prompt in the chat’s persona override.
- They turn persona mode on later and the same entry grows a face without a second copy.
- Binding to one model hides it from chats on other models and says so on the badge.
- Unbound entries say All models.
- Surprise me produces a description they can still edit. Generate that they cancel does not create a row.
- The six template names fill the form and do not overwrite a prompt they have already typed unless they tap the chip on purpose.
