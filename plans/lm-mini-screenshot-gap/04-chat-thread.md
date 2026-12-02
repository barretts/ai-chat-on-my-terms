# The chat thread

Images: 0209, 0210, 0211, 0212, 0213, 0214, 0215, 0216, 0217, 0218, 0219, 0220, 0221, 0222, 0223, 0312 (sheet only), 0313 (card only).

The thread underneath the sheets is one ongoing chat. Message bodies in this capture are user-authored adult roleplay. This file specifies chrome, actions, banners, and sheets. It does not specify that content, and the product must not ship those lines as samples.

## Header

- Back, to the list.
- Circular persona face (the crop from file 02). In 0313 the face is the yellow bird.
- A pill: **Chat** | **Voice**.
- Overflow, with a purple dot when this chat overrides something global (0223’s first item repeats that dot).

Tapping the title area opens a card (0313), not settings. The card shows the conversation title (truncated, with an eye and a pencil), then:

- **Persona** — Eniqwern,
- **Model** — Apple Intelligence, with the id `appleintelligence` underneath.

Eye and pencil on that card are preview and rename. The card closes when they tap away.

## Banners (0210, 0213, 0214)

Two banners can stack:

1. Red. **Connection failed.** A **Show details** action and a dismiss X.
2. Orange, when the failure looks like local-network permission. **Local Network access may be blocked.** “Go to Settings → LM Mini → Local Network and enable it.” Button **Open App Settings**. For this product the path is the system page for this app, not a copied “LM Mini” string.

Show details (0213) is a dialog. Title **Connection failed.** Body in the capture: `ClientException with SocketException: HTTP connection timed out after 0:00:08.000000, host: 192.168.1.213, port: 1234, uri=http://192.168.1.213:1234/api/v1/models`. Buttons **Copy** and **Dismiss**. Copy puts that text on the clipboard; the keyboard then offers **Paste from LM Mini** (0214). Our paste affordance should name this app.

The banner stays until they dismiss it or the next send works. Dismiss does not pretend the server is back.

## Messages

Assistant bubbles are dark, with the face, a timestamp, the model name under the bubble (examples: `qwen3.8-27b-mlx`, a truncated `qwen3.6-35b-a3…`), and an action row: copy, speak, regenerate, branch, delete.

User bubbles are the accent purple, on the right, with a person avatar, a timestamp, and: edit, branch, delete. No copy on the user row in these shots. No speak on the user row.

One assistant message shows a short refusal line plus a continuation marker `[[Previous conversation context — continue from here]]` and three pagination dots. The dots move among variants of that message (regenerate, or a branch tip). The marker is what compact, or a restored session, leaves behind so the model can continue. It is visible to the person, not a hidden system splice.

## Context bar (0210, 0217)

Above the composer: a token icon, **Context:** and a truncated count (`18,5…` when the tools row is open, **453%** when it is not), a pink bar, **Compact** (Pro badge in the reference), then icons for thinking, image, and a chevron that expands the tool row.

453% means the prompt is several times the loaded context. Compact is the action that fits history into the window. The parameter screen (file 07) defines the policy underneath: stop, roll, or cut the middle, and compact writes a summary aimed at 90% of the loaded context. The badge goes away. Compact is a normal control, available when the bar is over full, and quiet when it is not.

## Tool row (0217)

When the chevron is open: an **MCP** label, then pills **Think**, **Search**, **Code**. Search and Code carry a Pro badge in the reference. Here they are ordinary pills that light when this turn will use that tool. They reflect the tools screen (file 11): Search does nothing useful until web search or SearXNG is on, and the pill should say so instead of failing after send. Code is the sandbox, same rule.

## Composer

Placeholder **Type a message…**. Paperclip, mic, send. The paperclip opens 0215. The mic is dictation in Chat mode. The Voice pill is the call (0212), a different screen, not a bigger mic button.

Edit message (0220) is a dialog with the text, **Cancel** and **Save**. On the phone the return key inserts a newline. Send stays a button. That matches the enter-key setting’s phone default (file 05).

Delete (0222): “Are you sure you want to delete this message?” **Cancel**, and a pink **Delete**.

## Attach (0215, 0216)

**Attach File.**

- **Photo Library**
- **Take Photo**
- **Image from Files**
- Caption under the photos: “Requires a vision-capable model.”
- **Documents**: “PDF, Markdown, Excel (.xlsx), CSV, text, code, and more.”
- **Transcribe audio**: “Upload audio and ask AI about the transcript.”

Transcribe (0216): **Choose audio file**, types “WAV, MP3, M4A, AAC, CAF, FLAC…”. **Include timestamps** on, subtitle “Phrase-level timing for subtitles.” Segmented **Phrases** | **Words**. **Language** Auto-detect. **Cancel**, and **Transcribe** disabled until a file is chosen. The transcript comes back into the composer as something they can ask about, not as a silent attachment.

## Voice entry (0211, 0212)

Before the first call, a sheet: “Set up voice & audio. Voice chat needs the assistant to speak aloud. Download a voice for the most natural sound, or use your phone's built-in voices — no download needed.” Kokoro is shown **Ready**. **Not now**, **Continue**, **Voice settings**.

The call screen is nearly empty: a large glowing mic, “I'm listening — take your time,” an X, and a red mic button. The status bar shows the orange recording dot. Leave-the-call is X, not Back into settings. File 08 specifies the listen loop behind this screen.

## Overflow (0223) and export (0312)

- **Chat Settings** — purple dot when overrides exist. Opens file 05.
- **Appearance** — per-chat look, file 05.
- **Settings** — the app settings root.
- **Quick Support** — not opened. Treat as “get help without hunting the settings footer,” and point it at the same support destination as settings. Do not invent a second help desk.
- **Export & Share** — the sheet in 0312.

Export groups:

- **Standard**: **Export as PDF**, **Export as TXT**.
- **Pro Formats** in the reference: **Export as Markdown**, **Export as JSON**, **Export for Obsidian**. Those three are normal formats here. PDF and TXT stay for people who want a document or a plain file. Markdown is the everyday format for this product’s own notes. JSON is the full transcript for another tool. Obsidian is a vault-friendly markdown export (title, folder, and message breaks that survive import), not a live plugin.

## Branching (0221)

The sheet is a paywall in the reference. The picture is the spec: a message “Plan a 3-day trip” splits into Branch A “Beach days in Lisbon” and Branch B “Hiking in the Alps,” with B selected. Bullets: branch from any message; the original stays; switch between branches. The branch icon on a message does this. Pagination dots on a message move among siblings. Nothing is deleted by branching.

## Anniversary sheet (0209)

“7 months with LM Mini! / Half a year of privacy-first AI chat.” Stats: **129 Conversations**, **7 months Using LM Mini**. Then the Pro pitch. Do not build this sheet. A quiet “you’ve been at this a while” is optional and must not sell a subscription. If it ever exists, it is dismissible, not blocking the thread, and it does not invent stats the app does not have.

## What this app already does

The transcript streams, copies, stops, and speaks. The composer attaches and dictates. Chat settings and appearance exist as screens, not as this overflow. There is no connection banner of this specificity, no context percent, no compact-as-summary, no per-message branch, no variant dots, no title card with persona and model, no Chat | Voice pill, and no export sheet with these five formats. Edit and delete should be confirmed against the current transcript actions before building duplicates; the gap to close is the set above, not a second copy button.

## Felt experience

The thread tells the truth. They see who is speaking, which model wrote the line, whether the house server is actually reachable, and whether the conversation still fits. Voice is a mode they can enter and leave. A message can be copied, heard, tried again, split, edited, or removed without losing the rest of the night.

## Friction

A failed LAN server today is easy to experience as “the model is broken.” The reference separates “timed out talking to this host” from “the phone is not allowed to see the local network,” and it lets them copy the real error. Context overflow is invisible until a reply is nonsense or an error. Branching, in the reference, is explained before it is sold; here it is absent, so trying another answer means regenerating over the one they might have wanted to keep.

## Human cost

They lose a reply they liked because retry replaced it. They walk to the other side of the house to reboot LM Studio when the phone had simply denied local network. They keep talking past a full window and only notice when the character forgets the scene. They cannot hand the chat to Obsidian without a manual copy.

## The experience to build

Build the header, banners, message actions, context bar, tool pills, attach and transcribe sheets, voice call entry, overflow, title card, and export sheet as specified above. Use this app’s name in system paths and paste suggestions. Compact and branch are included capabilities, not purchases. The continuation marker is shown when a summary or a restored session stands in for earlier turns.

Quick Support and the anniversary pitch stay as small as the notes above. Do not design a second product around them.

## Success criteria

- With the LAN server off, the thread shows Connection failed, Show details reveals the host, port, and path, Copy puts that on the clipboard, and Dismiss closes the dialog without clearing the banner until they dismiss the banner.
- When local network permission is off, the orange banner appears and Open App Settings lands on this app’s system settings.
- Each assistant message shows the model that wrote it. The title card shows the persona name and the model name.
- At over 100% context, the bar is visibly hot and Compact rewrites history into a summary they can see, including the continuation marker, and the next reply still answers.
- Branch from a message keeps the original, adds a sibling, and the dots switch which sibling is on screen.
- Edit saves in place. Delete asks, and Cancel leaves the message.
- Attach offers photos, camera, files, documents, and audio. Transcribe stays disabled until a file is chosen, then inserts text, with phrase or word timestamps when that switch is on.
- Voice in the header opens the call, after the setup sheet when no speaking voice is ready. X returns to the same thread.
- Export produces PDF, TXT, Markdown, JSON, and an Obsidian-friendly markdown file for this chat.
- Tool pills match the tools that are actually enabled, and a disabled Search pill explains what to turn on.
