# Per-chat overrides, pictures, and the theme studio

Images: 0224, 0225, 0226, 0227, 0257, 0258, 0259, 0260, 0261, 0262, 0263, 0264, 0265, 0266, 0267, 0268.

Two different “this chat only” sheets exist. **Chat Settings** changes how the model behaves. **Appearance** (also titled Customize Chat) changes how the thread looks. Global appearance is a third place, reached from Settings.

## Chat settings (0224, 0225)

Title **Chat Settings.** Subtitle: “Override global settings for this chat only.” **Reset All** and a close icon.

Every knob is a row with its own toggle. Off means “using the global (or persona, or model) value,” and the row prints that value. On means this chat stores its own.

In the capture, all toggles are off except persona:

- **Model** off. Global: the long Qwen name.
- **Persona** on. Global shows a quote of the active prompt (user-authored; do not copy the quote). Segmented **Saved** | **Custom**. A row of circles: **D** Default, Mini’s photo, **T** Test, **E** Eniqwern with the selection ring. The preview under the circles is the start of Eniqwern’s prompt.
- **Reasoning Mode** off. Global: Off.
- **Temperature** off. Global: 0.5.
- **Max Tokens** off. Global: 5120.
- **Top P** 0.90, **Top K** 40, **Min P** 0.05, **Repeat Penalty** 1.10, **Context Length** 4096, **Tool Calling** Global On. Each has its own off toggle.

**Cancel** and **Save**. Reset All turns every toggle off and restores the inherited values. Save commits. Cancel drops the draft.

Custom, on the persona control, is a prompt that belongs to this chat and is not saved to the library until they explicitly save it there.

## Customize this chat (0226, 0227)

Title **Customize Chat.** “Override global appearance settings for this chat.”

- Background preview.
- **Using global** | **Set Custom**.
- **Dim wallpaper** 15%, a slider.
- **User Avatar** and **Assistant Avatar**, both “Using global” (person icon, and the yellow bird in the capture).
- **Chat Font**, dropdown **System Default**.
- A preview bubble: “Hello! How can I assist you today?”
- Color rows (0227): **User Bubble** light purple, **User Text** dark purple, **Assistant Bubble** gray, **Assistant Text** light gray. Each swatch opens a picker.

Set Custom on the background lets them pick a photo for this chat only. Using global points back at the wallpaper in appearance settings.

## Global appearance (0257, 0268)

**Appearance.** **Look & feel** row, value **Default**, subtitle “Clean deep purple Material 3 theme.”

**THEME**: **System** | **Light** | **Dark**, System selected.

**Low battery mode** off. “Turns off glass, shows plain text while the reply streams, and syncs Home/iCloud only after the message finishes. The screen stays awake until the reply is done so the stream is not cut off.”

**Glass effects** on. “Frosted blur on headers and menus. Turn off to run cooler and use less battery.”

Wallpaper block: a preview, **Wallpaper** “Photo behind every chat,” **Dim wallpaper** 15% “How dark to make the wallpaper behind your chat.”

Then the behavior rows (0268), which sit with pictures in the same scroll:

- **Follow new replies** on. “Keep the chat at the latest words as they appear.”
- **New chat suggestions** off. “Show scrolling prompt pills on empty chats.”
- **Legacy message input** on. “Use the classic compact composer instead of the new shine input.”
- **Enter key**: “Send on a computer keyboard, new line on phone.” Segmented **Auto** | **Send** | **New line**, Auto selected.

Auto is the sentence above. Send makes return send even on the phone. New line makes return a newline even on a hardware keyboard.

## Themes (0258–0264)

Segmented **My Themes** | **Community**.

My Themes: **Default**, built-in, checked, “Clean deep purple Material 3 theme.” **Messenger**, built-in, “Soft pink gradient inspired by modern messengers.” Fab **+ Create**.

Community empty (0259): “Community themes / Browse and download themes shared by other users,” button **Browse**. Loaded (0264): cards with a gradient, author, download count, and **Get**. Visible: **Mellow Dream** by SE, “Inspired by meadows.”, 2 downloads (the capture lists it twice); **Oxygen** by Bren, “Airy clean theme, fits at home on Apple devices.”, 1; **Latte** by PROXIMA, “Latte”, 1.

Community themes are a network catalog. This product can ship Default and Messenger, and a creator, without a public gallery. A gallery is a later, optional, explicitly chosen download, not part of feeling finished. Get must show what will change before it replaces the current theme.

**Create Theme** has tabs **Colors**, **Style**, **Preview**, and **Save** in the header.

Colors (0260): **Theme Name** required, placeholder “My Theme.” **Description** required. **Author.** **Dark Theme** off, “Designing for light mode.” **Seed Color** `#673AB7`. Rows that can follow the seed or be set by hand: User Bubble, User Bubble Text, Assistant Bubble, Assistant Bubble Text, Scaffold Background, Settings List Tiles. Each shows **Auto from seed** or **Auto**. **Background Gradient** with **+ Add**.

Style (0261, 0262):

- **Bubble Style**: **Rounded** (selected), **Tail**, **Flat**, **Pill**.
- **Font Family**: System checked, Inter, Poppins, Sora (truncated), Manrope.
- **Show Profile Images** on. “Display avatars in conversation list and chat.”
- **Avatar Size**, a Smaller—Larger slider, with a reset-to-default under it.
- **Custom Icons.** “Upload custom images to replace default icons.” Slots, labeled: Conversation list — Filter, Folders, Search, Settings. Chat window — Voice, Menu, Settings. Message input — Attach, Mic, Send.

Preview (0263) shows a light sample: list rows “Weekend plans,” “Flutter project,” “Recipe ideas,” with times, and a short pasta-dinner exchange. Avatars in the sample are the theme’s icons, not the person’s photos, when profile images are off. With them on, the preview should use the real default faces.

## Pictures (0265, 0266, 0267)

This is how expressions from file 02 show up in every chat.

- **Hide pictures** off. “Remove avatar icons from chat messages.”
- **Face at the top** on. “Show a small picture in the chat header.”
- **Picture above messages** off. “Place the face on top of the bubble.”
- **Picture size**, slider, **Size 26**.
- **You** — “How you look in chats.”
- **AI** — the yellow bird, “Default look for the AI,” with a clear.
- **Character expressions**: **Both**. Menu (0267): **Both**, **Large sprite**, **Message avatar**, **Off**.
- **Sprite size** Medium.
- **Sprite position** Right.
- **Outfit changes** “The character changes clothes when the story calls for it,” value **Ask first**.
- **Show the character its own look** on. “Shares the persona's picture with the A.I. model. Vision models get it when a chat starts and when the outfit changes.”
- **Create missing expressions while chatting** off. “After a reply with a new mood, your image server makes that expression.” The reference marks this Pro. Here it is off by default because it spends image-server time, and on when they ask.
- **Full-width replies** off. “Your messages stay in a bubble. Assistant text uses the whole row.”
- **Text size** 14. Preview “Hello! This is how your chat messages will look.” with copy, speaker, and regenerate icons so the action row scales too.
- **Button size** 14, slider continuing below the fold in 0266.

Ask first means a reply that implies a new outfit raises a confirmation before the picture changes. The other honest values, to ship with the control, are **Always** and **Never**. The capture only shows Ask first; name the others in the menu and do not pretend they were on screen.

## What this app already does

Chat settings already explain that chat overrides win over persona, model, and global, as one form rather than a row of inheritance toggles. The theme editor has bubble styles. Appearance behavior has glass, a low-battery profile, and full-width replies. There is no per-chat appearance sheet, no wallpaper dim, no custom icon slots, no community browser, no picture/sprite/outfit section, no new-chat suggestion pills, no legacy-versus-shine composer switch, and no enter-key Auto/Send/New line control on this screen (the composer does already treat return as newline or send in code paths).

## Felt experience

Global look is the house. A single chat can close the curtains, change the faces, and change the sampling, and every one of those choices shows the inherited value so they know what they are overriding. A theme is something they can try from a seed color and see on a sample before they save it. Characters can stand beside the text, or stay as a small face, without a separate art app.

## Friction

Inheritance is a sentence at the top of a long form. The reference makes it a switch on each row, so “temperature is 0.5 because that’s the global” is visible at the knob. Pictures and themes are powerful in the reference and buried in one Appearance scroll; that scroll is long, but it is one place. Splitting “glass” into a behavior panel and “colors” into a theme document is fine internally and confusing if the person cannot find wallpaper, faces, and low battery together.

## Human cost

They set a temperature on one chat and cannot tell, later, whether this chat or the whole app changed. They want the bird only on this roleplay thread and the default face everywhere else, and they have no per-chat picture. They turn glass off to save battery and still do not get the reference’s promise: plain streaming text, and a screen that stays awake until the reply finishes.

## The experience to build

- Chat settings as inheritance rows for model, persona (saved circles plus custom), reasoning, and the sampler values from 0225, plus tool calling. Each off-row prints the inherited value and where it came from when it is not global (persona or model). Reset All, Cancel, Save.
- Customize Chat for background, dim, both avatars, font, and the four bubble colors, scoped to this conversation, with Using global as the way back.
- Appearance brings look-and-feel, theme, low battery, glass, wallpaper, pictures, and the four behavior rows into one scroll, with themes and the creator one tap in.
- Ship Default and Messenger. The creator has Colors, Style, and Preview, including the icon slots. Community browse is out of the first cut; leave a clearly optional later note, not a dead Browse button.
- Pictures behave as the toggles describe. Outfit changes default to ask first. Create-missing-expressions defaults off and uses the image server they already configured.
- Low battery does all three things in its subtitle: no glass, plain streaming text, and deferred sync until the message finishes, while the screen stays on for that reply.
- Enter key Auto matches the subtitle. The phone edit dialog in file 04 stays a newline.

## Success criteria

- With every chat-settings toggle off, the rows show the same numbers as global parameters, and Save changes nothing.
- Turning temperature on, setting 0.9, and Save affects only that chat. Reset All removes it.
- Persona circles select Eniqwern for this chat while the library’s active prompt stays Test.
- A custom wallpaper at 15% dim appears in this chat and not in the next one. Using global restores the shared wallpaper.
- Low battery on: headers are not frosted, the streaming reply is plain text, and the display does not sleep mid-reply.
- Create Theme from seed `#673AB7` in light mode shows auto colors, Rounded bubbles, and the sample conversation before Save. Saved, it appears under My Themes and can be selected.
- Replacing the Send icon changes the composer send glyph and nothing else.
- Face at the top on shows the crop in the header. Large sprite shows the mood art to the right at medium size. Off shows neither.
- Full-width on: the person’s messages stay in a bubble; the assistant’s text uses the row.
- Enter key Auto: return sends from a hardware keyboard and inserts a newline on the phone keyboard.
