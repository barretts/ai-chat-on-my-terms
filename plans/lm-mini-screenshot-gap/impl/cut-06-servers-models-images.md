# Cut 6 — Models, servers, and images

State: **implemented** for the settings root on the connections panel, a checked saved server on the next message when that server is already a chat registration, an explicit on-device check, the models catalog, the image screen, Generate on the expression grid when the image backend returns a picture, and create-missing-expressions once it is turned on. Not a ledger card. Do not mint a task ID.

Session-only, or not a live picture yet: Connections advanced knobs reset when Settings closes. The image form (backend, URL, test, prompt style, templates, parameters) resets when the image screen closes; enable, review, and auto-generate are saved. That form does not rewrite the saved media server, so grid generation and create-missing follow the saved server for the ComfyUI workflow override. A queued image job does not return a sprite URI, so the grid fills only when the backend returns a picture. Gallery rows have no message id, so Open in chat stays hidden even though the callback is passed. A checked connection with no linked chat registration does not replace the conversation provider. The unset on-device default does not clear an existing provider. Unlabeled expression cells stay unlabeled and are not stored. A persona-bound model still wins over the checked server.

Source: [12-priority.md](../12-priority.md) Cut 6, [06-settings-servers-models.md](../06-settings-servers-models.md), [09-images.md](../09-images.md).

Depends on: Cuts 2 and 5 only for the last optional step (generate on the expression grid, and create-missing-expressions). The settings root, catalog, and image screen can be built before that step. Do not start Cut 7 in the same step. The tools page is Cut 7. The Advanced row may link to it.

Deferred proof: T159A for LAN, on-device, and providers. Image backends are T159C.

Owned paths: settings root (the screen file was not opened this pass; connections and models screens exist at `apps/mobile/features/connections/screen.tsx` and `apps/mobile/features/models/screen.tsx`), plus an image-generation screen. Media jobs are claimed by file 09 and the screen file was not opened. `pnpm test:connections`, `pnpm test:models`, `pnpm test:models-ui`, and `pnpm test:models-fit` exist.

## Settings root

- **Behavior:** The root follows file 06’s order, without the Pro catalog and without a FREE badge. **Advanced** defaults off and hides runtime info, arena sharing, embeddings, semantic search, idle TTL, and other knobs that are not needed to chat. Everyday rows stay visible either way. The footer uses this product’s name, version, and one-line description.
- **Surfaces:** settings root. Legal and support rows are links, not new features. Support does not open a public board.
- **Already exists:** File 06 says connections, a models screen, on-device GGUF, and a curated download path exist, and that this grouping and the Advanced switch do not. Unverified.
- **Check:** A settings test snapshots section order with Advanced off and on. No row shows a price.
- **Out of scope:** The account sheet. Guest stays the normal state. Do not build Sign in with Apple, Google, or email to match the shot.
- **Open question:** none for the root order.

## Servers

- **Behavior:** The server section shows a status line, **Test servers**, an on-device row with the engine name, one row per saved server with the active one checked, pencils, more-servers, and add-server. The checked server is the one a new message uses. Test on a dead host sets Action Required and does not clear the check until they pick another. Pencil edits that host.
- **Surfaces:** `apps/mobile/features/connections/screen.tsx`.
- **Already exists:** File 06 says a connection screen lists endpoints. The checked-row and test line are the gap. Unverified.
- **Check:** `pnpm test:connections`. A fixture with two hosts uses the checked one, and a failed test leaves the check in place.
- **Out of scope:** Copying the capture’s IP addresses or the trycloudflare host. Those are that phone’s configuration.
- **Open question:** none.

## Add server

- **Behavior:** The sheet lists the six local kinds in file 06: LM Studio, LM Studio via USB, Ollama, oMLX, JAN AI, and Unsloth. Below them, list this product’s existing cloud kinds by their own names. USB explains a cable to a Mac. Remote explains pairing. When both a cable and a relay exist, the sheet says which one is active.
- **Surfaces:** connections screen.
- **Already exists:** File 06 names the cloud kinds this product already has: OpenAI, Anthropic, Gemini, Mistral, OpenRouter, DeepSeek, Z.ai, Vercel Gateway. Whether each is actually shipped is unverified. Do not add a kind that the connections code does not already have.
- **Check:** `pnpm test:connections` creates each local kind the app can already address, and each cloud kind the provider packages already register. It does not register a new provider.
- **Out of scope:** A “Mistral, DeepSeek & more” paywall row. Inventing kinds that were below the fold and are not already this product’s.
- **Open question:** The rest of the add-server sheet below Unsloth was not captured. Cloud rows are limited to kinds already in the product. Anything else stays off the sheet.

## Engine, unload, and empty models

- **Behavior:** The engine sheet offers **GGUF** and, on Apple Silicon, **MLX**. The reference name fllama is not shown. Unload drops the loaded model; the next send loads it again. A server that cannot be reached shows **No models available** and offers Test, rather than implying the person owns zero models.
- **Surfaces:** models screen and connections screen.
- **Already exists:** File 06 says there is no GGUF-versus-MLX picker and no unload row. The on-device path is described as llama.cpp via llama.rn. That description is unverified.
- **Check:** `pnpm test:models` switches the subtitle between GGUF and MLX where the platform fake allows MLX, unloads, and shows the unreachable empty state.
- **Out of scope:** MLX on a platform the app does not ship it for. Hide the row there.
- **Open question:** none.

## Catalog, import, and language

- **Behavior:** The catalog searches, filters downloaded, groups by family, and filters GGUF and MLX. It shows a RAM line, variant badges, and a tight-RAM warning that does not block download. Apple Intelligence appears only on devices that have it, and selecting it updates Model Selection. Import copies a `.gguf` or an MLX folder (`config.json` and `.safetensors`) and leaves the source in place. Hugging Face browse and paste-link need no key; chat and compatible filters default on. Language changes chrome only, with the seven choices file 06 lists, System Default following the phone.
- **Surfaces:** models screen. `pnpm test:models-ui` and `pnpm test:models-fit`.
- **Already exists:** File 06 says Hugging Face enqueue exists in packages and is not this browse / paste-link sheet, and that family grouping, RAM fit, and Apple Intelligence are absent. Unverified.
- **Check:** `pnpm test:models-fit` warns on a large fixture and still allows the download. A models-ui test pastes a fixture URL and cancels. A language test switches a chrome string to Deutsch and leaves a persona prompt in its original language.
- **Out of scope:** The Pro badge on a catalog row. The capture’s repo list is an example of the layout, not a required catalog.
- **Open question:** none.

## Remote and advanced knobs

- **Behavior:** **Remote Access** opens pairing. The diagram’s states are unpaired, paired, and relay unreachable, with **Pair** and **Not now**. Semantic search stays behind Advanced and stays off until an embedding model is chosen. Idle TTL shows “Using LM Studio default (60 min)” and does not open a guessed menu. Share Arena speed results is a row, default off, and does nothing until Cut 8.
- **Surfaces:** settings advanced block; the pairing screen if one already exists. File 06 says pairing exists off the main path. The screen file was not opened.
- **Already exists:** Pairing and semantic search are claimed off the main path. Unverified.
- **Check:** A settings test opens pairing from the row and does not show a paywall. Idle TTL has a single visible value. The arena-share switch is off and sends nothing.
- **Out of scope:** Building the relay. Implementing anonymous upload (Cut 8).
- **Open question:** Idle TTL’s other choices were not opened. Do not add menu items.

## Image generation screen

- **Behavior:** The screen matches file 09: enable, gallery, on-device browse, the four backends, URL, test, find on network, prompt style with a 300-character counter, the two toggles, and generation parameters. Enable off hides image controls on messages. The first failure names the URL. Test reports whether the server answered. Find fills a URL they can still edit. Empty prompt style means tag-style prompts for A1111; a sentence is what Flux-style backends receive. ComfyUI shows workflow controls and marks the A1111 sampler block inactive. On-device Core ML is iOS only and hides elsewhere with one sentence.
- **Surfaces:** image settings. File 09 says a media screen exists for jobs, review, and a gallery. The path was not opened, so the claim is unverified.
- **Already exists:** File 09 says there is no master switch with this backend menu and no A1111 parameter block with these defaults. Unverified.
- **Check:** An image-settings test covers enable, a failed test that names the URL, prompt-style empty versus one sentence, and the inactive sampler block under ComfyUI. There is no dedicated script; add the test beside the screen that owns the form.
- **Out of scope:** A separate image subscription. Cloud uses keys they already stored.
- **Open question:** none for this screen.

## Gallery and on-device checkpoints

- **Behavior:** The gallery’s empty state is file 09’s sentence. A filled item opens, returns to the message that made it, or deletes. Do not invent filters. The on-device list shows size and RAM fit, with no free-tier lock. A 5.7 GB pack on a 12 GB phone warns and still downloads if they confirm.
- **Surfaces:** gallery and the on-device list.
- **Already exists:** A gallery is claimed. The empty copy and the RAM warning are the gap. Unverified.
- **Check:** A gallery test opens a fixture image onto the fixture message id. `pnpm test:models-fit` style warning for the 5.7 GB row.
- **Out of scope:** Filters that were not in the capture.
- **Open question:** none.

## Expression templates and parameters

- **Behavior:** Templates that file 09 transcribes in full round-trip through reset. Clearing a field restores that default, not a blank. Placeholders stay the curly-brace set that was visible. Outfit generation uses the outfit template. The face-only template does not mention clothing changes. Parameter defaults are file 09’s: negative prompt, 20 steps, CFG 7, 512 square, seed −1, batch 1, Euler a, Automatic, faces off, tiling off. Reset restores them. Seed −1 is a new seed; a fixed seed repeats. Review-before-sending shows the filled prompt once. Auto-generate stays off until they turn it on, and runs only when the assistant message contains an image prompt.
- **Surfaces:** image settings.
- **Already exists:** File 09 says the expression-prompt editor and this A1111 block are absent. Unverified.
- **Check:** An image-settings test resets each fully transcribed template and the parameter block, and asserts auto-generate does not run without an image prompt in the message.
- **Out of scope:** Mixing `%PROMPT%` workflow tokens into these templates. A content policy added to the template text.
- **Open question:** The face-and-pose template is cut off at “in the”. Keep the visible clause. Do not extend it. That template’s missing words stay blocked.

## Generate on the grid

- **Behavior:** After the image server works, Cut 2’s **Generate** can fill missing moods from the current picture and leave existing ones alone unless they ask to replace. Cut 5’s create-missing-expressions can call the same server, and stays off until they turn it on. Persona workflow JSON still overrides only when the backend is ComfyUI.
- **Surfaces:** personas screen and appearance pictures, calling the image screen’s backend.
- **Already exists:** File 02 says the media row waits until a ComfyUI workflow is configured. Unverified.
- **Check:** A persona test with the image backend faked fills an empty mood and does not replace a mood that already has a sprite.
- **Out of scope:** Doing this before a backend can be selected. Shipping it as a purchase.
- **Open question:** Unlabeled expression cells stay unlabeled. Generate may fill a cell the person picked. It does not invent a name for it.
