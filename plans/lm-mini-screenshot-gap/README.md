# Screenshot gap plan

This folder is the plan for closing the felt gap between **AI Chat on My Terms** and the reference app in `lm-mini-screenshots/`. It is a writing plan only. Nothing in this folder is an implementation task card, and it does not replace [the execution ledger](../README.md). Session checkpoint: [handoff.md](../../handoff.md).

Captured reference: **LM Mini 1.10.13 (Build 177)**, footer line “A Pocket A.I and companion app for LM Studio, Ollama and oMLX.” The phone in the shots reports **12 GB RAM** and **MLX ready**. Clock runs about 4:53–5:24. List dates use day/month (`18/9/2026`, `11/9/2026`, `6/5/2026`). The account chip says **FREE** and the account screen says **Guest / Not signed in**.

135 images, `IMG_0191.PNG` through `IMG_0325.PNG`. The [index](00-screenshot-index.md) names every file. Later files transcribe the chrome, copy, and states so the images do not need to be opened again.

## How to read this

1. [00-screenshot-index.md](00-screenshot-index.md) — which image is which screen.
2. Surface files `01`–`11` — what the reference shows, what this app already does, and the experience still missing.
3. [12-priority.md](12-priority.md) — the order to build in, and what not to copy.
4. [impl/README.md](impl/README.md) — how to implement those cuts. Still a writing plan. It does not add task cards or a second execution ledger.
5. [pro-pages.md](pro-pages.md) — the reference screens where Pro, a FREE chip, an upgrade line, or a purchase lock is required. It describes those pages. It does not add a price, a badge, or a purchase. The behavior under each gate stays in the surface file and the cut already named there.

Each surface file uses the same close:

- **Felt experience** — what a person is trying to feel.
- **Friction** — where the current app makes them work for it.
- **Human cost** — what that costs them if it stays this way.
- **The experience to build** — the behavior, in product language, not a schema.
- **Success criteria** — what a person can do, and see, when the gap is closed.

## Product stance

LM Mini puts a gold **PRO** badge and a paywall on a long list of capabilities (web search, memories, group chat, remote access, branching, compact context, Hugging Face import, cloud APIs, rich export, app lock, storage, analytics, live activity, on-device catalog size, character generation). Prices on screen: **$2.50/mo**, billed yearly at **$29.99**; monthly **$4.99**; lifetime **$119.99**. Anniversary copy says “Pro adds 21 features.”

Do not build that store, that badge, or that pitch. The pages that carry it are listed in [pro-pages.md](pro-pages.md). This product’s promise is chat on the person’s own hardware, own models, and own keys, without a subscription gate. Where the reference locks a capability this product already claims, the plan treats it as ordinary. Where the reference sells an account, encrypted cloud backup, or a public feature-request board, those stay optional and later. They are not what makes the app feel unfinished next to these screens.

## What is not transcribed

Several chat bubbles, and one saved system prompt named **Test**, are user-authored adult roleplay. The plan records that those surfaces exist (a freeform prompt can be the active prompt; messages have actions; export and a title card can open over a live thread). It does not quote that text, and it does not treat it as a template, sample, or product voice.

Server addresses visible in the capture (`192.168.1.213:1234`, `192.168.1.118:10247`, a `trycloudflare` host) are that phone’s configuration, not requirements.

## What “close” already means

The app already has the bones of the same product: a chat transcript, personas with a prompt, accent, and voice, a persona generator, memory facts, group rooms, a history list with archive and folders, chat settings with Chat / Persona / Model / Global scope, a theme editor and glass / low-battery / full-width behavior, Kokoro and Piper voices, Whisper transcription, ComfyUI-oriented media jobs, tool settings, connections, on-device GGUF, and an app lock. Pairing, sync, and semantic search exist in code and are not the everyday phone surface.

The gap is that the reference feels like a **companion you keep on the home screen**: people in a list, a face on the thread, a voice you can call, and settings that say what is global and what this chat changed. This app still feels like a **capable studio**: the same jobs, reached through panels, with engine words on the labels.

## Current-app anchors used while writing

Checked against source on 2026-11-30, not against the September public-docs inventory alone.

| Surface | Where it lives now | Shape versus the shots |
| --- | --- | --- |
| Chat list | `apps/mobile/features/history/screen.tsx` | Recent / Archived, search, per-row archive and delete, link into Library folders. No Chats / Groups pill, no persona strip, no Chat / Group fab. |
| Personas | `apps/mobile/features/personas/screen.tsx`, `features/persona-generator/` | Prompt, voice id, accent, model binding, generator. Workflow row waits until ComfyUI workflows exist. No scene card, expression grid, outfit, or face crop. |
| Group setup | `apps/mobile/features/group-setup/screen.tsx` | Labels: Discussion, Independent, Round robin, Dice roll, Topic interest, Complete replies, Live text. |
| Group turns | `packages/groups/turns` | Round-robin, mention detection, and reply-to-user-only already exist in the turn planner. The setup screen does not speak in the reference’s words. |
| Chat settings | `apps/mobile/features/chat-settings/screen.tsx` | One long form. Copy already says chat overrides beat persona, model, and global. Not a per-knob “Global: …” sheet with persona circles. |
| Appearance | `features/themes/theme-editor.tsx`, `features/appearance-behavior/` | Bubble styles, glass, low battery, full-width replies. Not the icon studio, community browser, or per-chat picture section in the shots. |
| Voice | `features/voice/screen.tsx`, `features/speech/screen.tsx` | Packs, read-aloud, Whisper file transcription with playback. Not the call screen, continuous listen loop, or pause-before-send controls in the shots. |
| Context “compact” | composer layout tests | A density control for the composer. Not the reference’s “fit history into 90% and write a summary.” |
| Branching | — | No conversation-branch surface. |
| Arena | `arena_sessions` table only | No Arena screen in `apps/mobile/features`. |
| Widgets | `features/widgets-ios/snapshot-publisher.ts` | Snapshot publishing exists. The widget settings screen in the shots does not. |
| App lock | `features/app-lock/` | Present, including a Pro gate inside this app’s billing port. The screenshot plan does not ask to keep a paywall. |
| Memory | `features/memory/screen.tsx` | Saved facts with scope. Separate from the reference’s “About you” blurb sent with every chat. |
