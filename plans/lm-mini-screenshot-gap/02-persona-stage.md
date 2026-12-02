# The persona as a place

Images: 0194, 0195, 0196, 0197, 0198, 0199, 0200, 0204, 0205. Expressions as a system continue in the Pictures settings (file 05) and the image prompt templates (file 09). This file is the place a person meets the character.

## Profile card (0194, 0204, 0205)

A full-bleed photograph is the background (in the capture, a person in a library, with drawn circuit lines on the face). Over it:

- Back.
- A theater-masks icon (expressions).
- A memory / brain icon.
- A pencil (edit the prompt).
- A right-hand rail of lock icons, each with its own overflow. The capture does not open those menus. Treat them as per-item locks (the public inventory’s “isolate this persona from shared memory”), and design the menu only after one is actually specified. Do not invent lock categories.

The name **Mini** sits on the photo. The system prompt is truncated, with **Read more**. Expanded, the same card shows **Show less** (0204, 0205). The prompt in the editor (0197) is the ordinary helpful-assistant text: be helpful, concise, and practical; ask a clarifying question when needed; give actionable steps; stay warm without being overly casual; say when unsure. That text is safe to keep as an optional starter. It is not the only kind of prompt people save.

Chips under the prompt: a color dot labeled **Color**, and a person chip **Adam** (the voice).

A composer is pinned to the card: placeholder **Message this persona…** and a send button. The keyboard can be up on this card. Sending from here opens a chat already bound to this persona.

## Expressions (0195, 0200)

Header has an info icon. Sections:

- **Outfits.** A **Default** thumbnail, and **New outfit** with a Pro badge and a plus in the reference. Ignore the badge. A new outfit is “dress this same person in something else,” starting from the current picture.
- **Look in chat.** A scene card, “Picture behind this character's chats,” plus an image action and a sparkle action.
- **Expressions.** Count **0 of 28**. Buttons: **Import sprites**, and **Generate** (Pro in the reference). A grid of cards labeled **Missing**.

Visible names, in order, before the fold cuts them off: admiration, amusement, anger, annoyance, approval, caring, confusion, curiosity, desire, disappointment (truncated on screen), disapproval, disgust. The header says 28, so sixteen names are not in the capture. The visible names are the start of an alphabetical emotion list. Confirm the remaining sixteen when implementing; do not ship invented labels as if they were read off the screen.

Import sprites means the person already has a set of pictures and is placing them on these moods. Generate means one picture becomes the set.

The paywall sheet (0200) explains the promise with a preview: a character reacting, and two purple bubbles (“I got the job!” / “They cancelled our trip.”). Body copy, paraphrased from the sheet: generate a full expression and pose set from one picture; dress the same character in new outfits; generate a scene behind the chat. That is the experience. The purchase buttons are not.

## Face crop (0196)

Title **Choose face for bubbles.** A circular crop sits on the scene photo. Copy: “Pinch to zoom · drag to move the face. What you see in the circle is the chat bubble.” Bottom: minus, plus, **Bubble preview**, a circular result, and **Done**.

This is how a wide scene becomes the small face in the transcript. It is not a separate avatar upload, though the editor also has an avatar row.

## Editor (0197, 0198, 0199)

**Edit System Prompt.**

- **Prompt Name**: Mini.
- System prompt, the full text, not the truncated card.
- **First message** optional, empty in the capture.
- **Persona Mode** on. Subtitle: “Add avatar, accent color, voice, and preferred model for group chats.”
- Avatar row: a custom image is set, with a clear (X) and an image picker.
- **Accent Color**: a teal swatch, “Custom color,” clear, and a palette. The palette (0199) is three rows of six vivid swatches (reds, pinks, purples, blues, cyans, greens, yellows, oranges) plus brown and slate.
- **Expressions**: “None yet,” chevron into 0195.
- **Preferred Model**: “None (use any),” opening 0201.
- **Voice**: provider **Kokoro**; voice **Adam** with clear and a menu; **Speech Speed** “Use global speed,” value **1.3x**, with a slider. Provider and voice sheets are in file 08.
- **ComfyUI workflow**, with a refresh: a dropdown “Use global setting,” then “Custom workflow JSON (optional).” Help: “Paste an API-format workflow. Supports %PROMPT%, %LORA%, %LORA_WEIGHT%, and other placeholders. This assignment applies only when ComfyUI is the active image provider.”

## What this app already does

The persona editor has a system prompt, a voice id, an accent color, and a preferred model binding. The generator exists. The media row tells the person the app default workflow is used until ComfyUI workflow binding is configured. Memory facts can be scoped to a persona.

There is no stage. Opening a persona opens a form. There is no scene, no “message this persona” composer on the card, no expression grid, no outfit, no face-crop for the bubble, and no first-message field on this screen.

## Felt experience

Mini is someone they can look at and write to. The photo is the room. The face in the chat is a deliberate crop of that photo, not a leftover thumbnail. Moods, clothes, and the scene are part of the character, waiting at 0 of 28 until they want them, not a hidden art tool.

## Friction

Today a persona is a document: prompt, color, voice id. The reference puts the document behind a pencil and puts the person in front. They cannot see how Mini will look in a bubble until they are already in a chat, and they cannot start that chat from Mini’s own page.

## Human cost

People who want a companion get a configuration file. People who want a plain system prompt (file 03) are fine. People who turned Persona Mode on, because they wanted a face and a voice in the group, never get the face they aimed at.

## The experience to build

- A persona with a picture opens on the stage: photo, name, prompt with read more / show less, color chip, voice chip, and a composer that starts a chat bound to them.
- Pencil opens the editor. Masks open expressions. The memory icon opens that persona’s memories, including the choice to keep them out of the shared pool (the lock rail’s job, once a single lock meaning is confirmed).
- Editor fields match the capture: name, prompt, optional first message, persona mode, avatar, accent (same swatch set, plus custom), expressions row, preferred model, voice provider, voice, speed that can follow the global speed, and a ComfyUI workflow override that only applies when ComfyUI is the image provider. Placeholders `%PROMPT%`, `%LORA%`, `%LORA_WEIGHT%` are the ones written on screen; file 09 records the longer set from the public guide and says which were actually visible.
- Expressions: outfits (default plus new), a scene used behind this character’s chats, and a 28-mood grid that starts empty and can be filled by import or by generate-from-the-current-picture. Missing cells stay visible and labeled. Generating is a normal action here, not a purchase.
- Face crop is pinch and drag, with a live bubble preview, and Done writes the circle onto the chat avatar.
- First message, when set, is the opening line of a new chat with this persona, shown as the assistant, not silently prepended with no way to see it.

## Success criteria

- Mini’s card shows the photo, the prompt, the color, and the voice, and **Message this persona** opens a thread whose header face is Mini.
- Read more and show less do not navigate away.
- The bubble face is the circle they framed, and they can redo the crop.
- The expression grid shows 0 of 28 with the captured names on the first screen and the rest confirmed before labels ship. Import attaches pictures to moods. Generate fills missing moods from the current picture and leaves existing ones alone unless they ask to replace.
- A new outfit and a scene are optional. A persona with neither still chats.
- Preferred model “None (use any)” means the chat’s current model. A chosen model is the one offered when this persona is in a group.
- Voice Adam at 1.3x speaks this persona when read-aloud or the call uses their voice, and “use global speed” follows the voice settings slider.
- A pasted ComfyUI workflow is used for this persona only while ComfyUI is the active image backend, and the global workflow remains for everyone else.
