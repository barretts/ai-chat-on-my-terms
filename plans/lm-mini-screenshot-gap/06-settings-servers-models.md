# Settings root, servers, and on-device models

Images: 0228, 0229, 0230, 0231, 0232, 0235, 0236, 0237, 0238, 0239, 0240, 0241, 0242, 0243, 0244, 0256, 0293, 0305, 0308.

The root is the map. Later files own voice, images, parameters, tools, and the data sheets. This file owns the list itself, servers, and the model catalog.

## The root

Header: back, a **Settings** pill, an **Advanced** switch (on in the whole capture), and an account avatar with a **FREE** badge. Drop the badge and the store. The avatar can open account status if an account exists; it is not a paywall button. Advanced, when off, hides the Advanced Features block and the long Pro catalog. Build Advanced as “show the knobs most people never need,” default off, and keep everyday rows visible either way.

Order when Advanced is on:

**SERVER.** A status line, in the capture **Action Required**, and **Test servers**. Then:

- **Run AI on this device** — “Works offline — no computer needed,” with a pencil. After they pick an engine (0237) the subtitle becomes **Engine: fllama (GGUF)** and the row is checked.
- One row per saved server. Three LM Studio rows are visible: `http://192.168.1.213:1234` checked, `http://192.168.1.118:10247`, and an `https://…trycloudflare…` host truncated. Each has a pencil. The checked row is the one chats use.
- **More servers** — “Add, rename, or manage all servers.”
- **+ Add Server.**

**REMOTE ACCESS.** **Remote Access** — “LM Studio from anywhere.” Pro in the reference. This product already intends pairing; the row should open the pairing flow, not a purchase sheet. The explanation sheet is 0243.

**MODELS.**

- **Model Selection**, currently the long Qwen name, later **Apple Intelligence** (0256) after they change it.
- **Model Parameters** — “Temperature, tokens, penalties.”
- **Personas and System Prompts** — shows the active name, **Test** in the capture.

**APPEARANCE, VOICE, AND MEDIA** (0229), untitled in the shot beyond the rows:

- **Appearance** — “Theme, backgrounds, avatars.”
- **Image Generation** — value **Disabled** while the master switch is off.
- **Voice Settings** — “Text-to-speech, voice input, and voice mode.”
- **Transcription** — “Whisper downloads and transcribed files.”

**PLATFORM** (0230):

- **Widget Settings** — “Configure home screen widgets.”
- **Apple Watch** — “Personas on the watch home screen, and whether assistant replies use a bubble.”
- **Siri & Shortcuts** — “Voice search, voice chat, sample Shortcuts, and the lmmini:// URL scheme.” Our scheme must not be `lmmini://`. Pick one scheme for this app and use it in the sample URLs (file 11).
- **Language** — **System Default**, opening 0293.

**DATA** (0231) is specified in file 11.

**ADVANCED FEATURES** (0232, 0301):

- **Show Runtime Info** off. “Display model architecture and runtime.”
- **Share Arena speed results** on. “Anonymous device + model + speed only. No prompts or answers.”
- **Live Activity** — “Process your A.I. request even when you exit the app or lock it.” Pro in the reference.
- **Embedding Model** dropdown, **None**.
- **Enable Semantic Search** off. “Find relevant messages using embeddings.”
- **Idle TTL** — “Using LM Studio default (60 min).”
- **Tool Calling** — “Tool calling enabled,” chevron into the tools screen.

Below that, the reference inserts an **LM MINI PRO** catalog (files 11 and the index). Do not add that catalog. If a row is a real feature, it lives in the section where the person would look for it (models, chat, tools, data), not in a store list.

**LEGAL** and **SUPPORT** (0235, 0308):

- **Documentation** — “Setup guides for Group Chat, ComfyUI, keyboard behavior, and more,” external link.
- **Privacy Policy** — “Chats stay on your devices.”
- **Terms of Service** — “Terms and conditions.”
- **Changelog** — “Version history & updates.”
- **Rate** — “Love the app? Leave a review on the App Store,” external.
- **Support / Feature Requests** — “Vote on features or submit your ideas.”

Footer: product name, **Version 1.10.13 (Build 177)**, and the pocket-companion sentence. Our footer uses our name, our version, and a one-line description of this product, not theirs.

## Account (0236)

“Sign in to sync Premium and create encrypted backups.” **Guest**, “Not signed in,” a Guest badge. A shield: “Chats stay on your device. Backups are encrypted with your passphrase.” **Secure Your Account**: Sign in with Apple, Sign in with Google, Continue with Email.

This is their account, for their subscription and their backup. Do not build it to match the shot. If encrypted backup ever exists, it is a data feature with a passphrase, and it does not require a store account to chat. Guest is the normal state.

## Engine sheet (0237)

“Choose how models run on this device.”

- **fllama (GGUF)** — “Cross-platform · GGUF,” selected in the capture.
- **MLX** — “Apple Silicon · faster.”
- **Browse on-device models.**
- Help: the model stays loaded between messages.
- **Unload model (free memory)**, warning styled.

fllama is the reference’s name for the GGUF runtime. This app’s on-device path is llama.cpp via llama.rn. The choice to expose is **GGUF** (works across the phones and desktops we ship) versus **MLX** (Apple Silicon, faster, iOS and Mac only). Unload is explicit because a loaded model is why the next message is fast and why other apps feel squeezed.

## On-device catalog (0238, 0241)

**On-Device Models.** Search. Filters **All** | **Downloaded**, and a **Group** checkbox (on), which clusters variants under a family. Segmented **All** | **GGUF** | **MLX**. Status **12 GB RAM · MLX ready**. Header icons: import (0240) and Hugging Face (0239).

**Apple Intelligence** is a card with a green edge, **In use**, an info button, a check, “Built into this device,” and a **Loaded** badge. It is the system model, not a file they downloaded. On iPhones that have it, it is a first-class choice. On devices that do not, the card is absent, not a broken row.

Families in the capture, each with a maker, a count, and a size range:

- **Qwen 3.5**, Alibaba, 4 models, 0.5–6.1 GB, “Best quality.”
- **Gemma 4**, Google, 3 models, 2.9–6.6 GB.
- **LFM 2.5**, Liquid AI, 8 models, 0.6–4.8 GB.
- **Ministral 3**, Mistral, 3 models, 2.8–8.5 GB.
- **Granite 4**, IBM, 6 models, 0.8–5.0 GB.

Inside Qwen 3.5 (0241):

- **4B** — Needs download. Badges: Best quality, Pro (ignore), Q4_K_M, Reasoning, Images. 3.2 GB, GGUF. Info and overflow.
- **2B** — 1.2 GB, Q4_K_M, Reasoning.
- **0.8B** — 0.5 GB, Q4_K_M, Reasoning.
- **9B** — “Needs download · May be tight on RAM,” Pro (ignore), Q4_K_M, Reasoning, Images, 6.1 GB.

Badges mean: quant, whether it is a reasoning model, whether it accepts images, and whether this phone is likely to struggle. “May be tight on RAM” is the important one. It does not block the download. It warns before a multi-gigabyte file lands.

The catalog is curated. Hugging Face browse is how they leave the curated list.

## Hugging Face (0239) and import (0240)

“Download from Hugging Face / Browse GGUF models — no API key needed.” Tabs **Browse** | **Paste link**. Search. Filters **LM Studio compatible** and **Chat models**, both checked, with an info control.

Rows show repo, author, download count, a **Chat** badge, and info. Visible: Qwen3.8-27B-GGUF (unsloth, 8.5M), Qwen3.8-Flash-Next-GSQ-RCO-GGUF (ISTA-DASLab, 8.0M), Qwen3.8-Flash-Next-GGUF (unsloth, 5.3M), gemma-4-26B-A4B-it-GGUF (unsloth, 5.2M), Ornith-1.5-9B-GGUF (ornith-ai, 5.1M), Huihui-Qwen3.8-27B-abliterated-GGUF (huihui-ai, 4.7M).

Paste link accepts a Hugging Face URL and resolves a GGUF file without an API key. Browse is a public listing, not their whole Hub. Filters default to chat models that this stack can run.

Import (0240): **Import GGUF file** “Single .gguf model file,” and **Import MLX folder** “Folder with config.json and *.safetensors (Apple Silicon).” Import copies into the app’s models. It does not delete the original.

## Add a server (0242)

“Local Wi-Fi, USB, or a cloud provider.” **On your network:**

- **LM Studio** — “Desktop app on this Wi-Fi.”
- **LM Studio via USB** — “Cable to Mac — no Wi-Fi needed.”
- **Ollama** — “Local models, free to use.”
- **oMLX** — “Apple Silicon MLX server.”
- **JAN AI** — “Local models from the JAN AI app.”
- **Unsloth** — “Unsloth Desktop on your computer.”

The sheet continues below the fold. Cloud providers are not visible in this capture. This product already has its own cloud kinds (OpenAI, Anthropic, Gemini, Mistral, OpenRouter, DeepSeek, Z.ai, Vercel Gateway). They belong on the rest of this sheet, named as themselves, not hidden behind the reference’s “Mistral, DeepSeek & more” paywall row.

USB is a cable to a Mac running LM Studio, detected without Wi-Fi. It is mutually exclusive with a remote relay in the reference’s own docs; the shot does not show that rule. When both exist, the add-server sheet should say which one is active.

## Remote sheet (0243)

A diagram: Phone — Secure relay — Home Server. The relay is marked **Blocked** with a broken link, because this account is not subscribed. Copy, as the experience and not the pitch: chat with LM Studio, Ollama, and the other servers on mobile data or any Wi-Fi; encrypted; only the paired phone; people on the same Wi-Fi cannot read it; the relay passes messages without saving them; pair once with a QR code in the companion app. **Get Pro** and **Not now** are the reference’s buttons. Ours are **Pair** and **Not now**, and the diagram shows paired / not paired / relay unreachable, never “blocked until you pay.”

## Empty model list (0244)

**Model Management** for a server that is not responding. Search, **All** | **Ready** | **Downloaded**, download and refresh icons. Empty: a cloud-off icon and **No models available.** This is the checked LM Studio while the connection banner in the thread is failing. The empty state should say the server could not be reached and offer Test, not imply the person owns zero models.

## Language (0293)

**Select Language.** **System Default** checked. Then English, Español, Deutsch, Français, Русский, 中文, each with a flag. This is the app’s chrome language, not the model’s language and not the speech language.

## What this app already does

Connections, a models screen, on-device GGUF, and a curated download path exist. Hugging Face enqueue exists in packages and is not this browse / paste-link sheet. There is no engine picker between GGUF and MLX, no Apple Intelligence row, no family grouping with RAM fit, no USB / oMLX / JAN / Unsloth rows on an add-server sheet, and no settings root with this grouping. Semantic search and pairing exist off the main path. The Advanced switch does not exist; knobs are spread across feature screens.

## Felt experience

Settings open on the question “who is answering”: this phone, or which computer. The row that is checked is obvious. Adding a server is a list of the programs they might actually be running, plus the cloud accounts they already use. On-device models are families they can judge against the RAM they have, with a warning before a tight fit, and a way out to any GGUF on Hugging Face.

## Friction

A connection screen that lists endpoints is accurate and feels like setup. The reference feels like a stereo receiver: inputs on top, the selected one checked, test in the corner. The model catalog without family, quant, vision, and “tight on RAM” makes every file look equally safe.

## Human cost

They download a 6 GB model on a 12 GB phone, the system starts jetsam-killing apps, and nothing warned them. They have LM Studio on a cable and the app only offers an IP address. They cannot tell which of three servers is the one the chat is failing to reach.

## The experience to build

- Settings root in the order above, minus the Pro catalog and the FREE badge. Advanced hides runtime info, arena sharing, embeddings, semantic search, idle TTL, and any other knob that is not needed to chat.
- Server section: on-device row with the engine name, one row per server with the active one checked, pencils for edit, more-servers, add-server, and test. Test updates the Action Required / Ready line.
- Add server lists the six local kinds from 0242, then this product’s cloud kinds. USB and remote each explain themselves. oMLX, JAN, and Unsloth are first-class local backends, not “custom URL” with a hope.
- Engine sheet: GGUF and, on Apple Silicon, MLX. Browse. Unload, with the warning that the next reply reloads.
- Catalog: search, downloaded filter, group by family, GGUF/MLX filter, RAM line, Apple Intelligence when the system has it, family rows, variant badges including the tight-RAM warning. Import file or MLX folder. Hugging Face browse and paste link, no key, chat-and-compatible filters on by default.
- Empty server models say the server is unreachable.
- Language list matches 0293, applied to chrome, leaving prompts and speech languages alone.
- Remote row opens pairing. The diagram’s three states are unpaired, paired, and relay unreachable.

## Success criteria

- The checked server is the one a new message uses. Test on a dead host sets Action Required and does not clear the check until they pick another.
- Pencil renames or edits that host. Add Server can create each of the six local kinds and each existing cloud kind.
- GGUF versus MLX changes the engine subtitle. Unload drops the loaded model and the next send loads it again.
- The Qwen-style family shows size, quant, reasoning, images, and a tight-RAM warning on the 9B-class variant. The warning does not block the download.
- Paste a Hugging Face GGUF URL and it becomes a download they can cancel.
- Import of a single `.gguf` and of an MLX folder with `config.json` and `.safetensors` both show up under Downloaded. The source file remains.
- Apple Intelligence appears only on devices that have it, and selecting it updates Model Selection.
- System Default language follows the phone. Choosing Deutsch changes chrome strings and not the persona prompt.
- Semantic search stays behind Advanced and stays off until an embedding model is chosen.
