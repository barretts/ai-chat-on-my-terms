# Image generation and expression prompts

Images: 0269, 0270, 0271, 0272, 0273, 0274, 0275, 0276, 0277. The persona’s own workflow box is in file 02. How sprites sit in the thread is in file 05.

## Master screen (0269, 0272, 0273)

**Image Generation.**

- **Enable Image Generation** off. “Show image buttons on chat messages.”
- **Generated images** — “View, open in chat, or delete.”
- **On-device (beta)** — **Browse on-device SD models.** “Download checkpoints, LoRAs, and VAEs to run Stable Diffusion locally.”
- **Backend** dropdown. Menu (0272): **AUTOMATIC1111 / Forge**, **ComfyUI**, **On-device (Core ML)**, **Cloud (OpenAI, Gemini, OpenRouter)**. The capture shows the first selected.
- Help line: “AUTOMATIC1111, ComfyUI, a cloud provider, or on-device Core ML (iOS).”
- **Server URL**, a **Test** button, and **Find on network**.
- **Image prompt style** 0/300. “How the AI writes image prompts for AUTOMATIC1111 / Forge. Leave empty for comma-separated tags. For Flux or Krea, try one natural English sentence describing the scene.”
- **Reset to default** under the style field.
- **Expression prompts** — “Instructions used to generate expressions, poses and outfits.”
- **Review Prompt Before Sending** off. “Edit the image prompt before generating.”
- **Auto-Generate Image** off. “Automatically generate image when AI provides a prompt.”
- **Generation Parameters** — “Steps, size, sampler, and more.”

Enable off means no image button on messages. The settings stay editable so they can set the server before turning it on.

Find on network looks for a local A1111, Forge, or ComfyUI and fills the URL. Test says whether that URL answered.

Cloud uses the keys they already stored for those providers. It is not a separate subscription.

## Gallery (0270)

**No generated images yet.** “Images you generate in chat are saved here.” From a filled gallery, each image can be viewed, opened in the chat it came from, or deleted. The capture does not show a filled gallery; do not invent filters. Open-in-chat scrolls to the message that requested it.

## On-device Stable Diffusion (0271)

**Storage used 0 MB.** “iPhone · 12 GB RAM.” Search. Filters **All** | **Checkpoints** | **LoRAs** | **VAEs**.

Banner: “Free tier / 1 free checkpoint (~1.5 GB). Pro unlocks SDXL (~6 GB) and more.” Drop the tier. Show size and RAM fit the same way as language models. A 5.7 GB SDXL pack on a 12 GB phone gets the same “may be tight” honesty, and it is allowed.

Rows:

- A Stable Diffusion checkpoint, name truncated, marked FREE in the reference. “Checkpoint · 2.5 GB · 512px / 512×512, Apple Core ML split-einsum. Smallest pipeline.” **Download.**
- **LCM-LoRA**. “LoRA · 134 MB / 4-step inference adapter. Faster generation.” Download.
- **SD VAE FT-MSE**. “VAE · 335 MB / Improved Stability VAE for SD 1.5 / 2.x.” Download.
- **SDXL Base 1.0 (Apple)**, warning, locked in the reference. “Checkpoint · 5.7 GB · 1024px / 1024×1024, Apple Core ML split-einsum. High quality.”

Core ML on-device is iOS. Other platforms keep A1111, Forge, ComfyUI, and cloud. The on-device row hides, with one sentence, where Core ML does not exist. It does not show a dead download.

## Expression prompts (0274, 0275)

Intro: “The words in curly braces are filled in for each image. A white background is added when Remove background is on. Clear a box to go back to the default.” Each box is counted out of **600**, with **Reset to default**.

**Face only (editing models)** — 197/600. “Change the facial expression to: {expression}. Keep the same character, hair, outfit, pose and framing, and the same visual style as the reference image (a photograph stays a realistic photograph).”

**Face and pose** — 264/600. Adds the body pose. The visible sentence includes “Keep the head the same size and in the same place in the” and is cut on screen. Keep that clause’s intent: the head stays put while the body pose changes. Confirm the tail of the sentence from a default-template source when implementing, and do not silently extend it with new instructions.

**Face and free pose** — 269/600. The whole body may move and lean to show the mood.

**From the avatar (editing models)** — 234/600. “Show the same character as in the reference image: same face, same hair, same eyes, same outfit, and the same visual style as the reference image (a photograph stays a realistic photograph). {framing}, facing the viewer, {expression}.”

**Outfit** — 187/600. “Change only the clothing to: {outfit}. Keep the same character, face, hair, pose and framing…”

**Outfit with a new pose** — 265/600. “Change the clothing to: {outfit}. Change the body pose to: {pose}. This is a new pose: do not keep the pose of the reference image. Keep the same character, face and hair…”

**Other models** — 85/600. “{appearance}, {expression}, solo, {framing}, looking at viewer, same character design.”

Placeholders actually visible: `{expression}`, `{framing}`, `{outfit}`, `{pose}`, `{appearance}`. The ComfyUI persona box also names `%PROMPT%`, `%LORA%`, `%LORA_WEIGHT%`. Those are a different syntax for workflow JSON. Do not mix the curly-brace expression templates with the percent workflow tokens.

Clearing a box restores that default. People editing these are directing an image model, including adult characters they already saved. The templates stay mechanical. The product does not add a content policy to the template text.

## Generation parameters (0276, 0277)

- **Negative Prompt**: “blurry, bad quality, worst quality, low quality.”
- **Steps** 20.
- **CFG Scale** 7.0.
- **Width** 512.
- **Height** 512.
- **Seed** −1, labeled “−1 = random.”
- **Batch Size** 1.
- **Sampler** Euler a.
- **Scheduler** Automatic.
- **Restore Faces** off. “Fix faces in generated images.”
- **Tiling** off. “Generate seamless tileable textures.”
- **Reset to Defaults** at the bottom.

These are the A1111/Forge knobs. ComfyUI uses the workflow instead, and the screen should say which set applies to the selected backend so they do not edit steps that the workflow will ignore. On-device Core ML uses the checkpoint, the LoRA, and the VAE they downloaded, and a smaller set of these knobs (steps, size, seed) rather than pretending Euler-a exists there.

## What this app already does

A media screen exists for jobs, review, and a gallery. Persona workflow binding is described as waiting until ComfyUI workflows are configured. There is no master switch with this backend menu, no on-device Core ML asset list, no expression-prompt editor, and no A1111 parameter block with these defaults.

## Felt experience

Images are a switch they understand: off means the chat has no image button. On means a server they tested, or this phone, can paint. Expression and outfit prompts are visible sentences they can edit, with the blanks labeled, not a buried preset. The gallery is where a picture can be found again and put back in the conversation it came from.

## Friction

A job queue is the right machinery and the wrong front door. The reference’s front door is enable, backend, URL, test, then the sentences the image model will hear. Backend-specific knobs that stay on screen for the wrong backend feel like the app ignored them.

## Human cost

They point at a dead port, wait, and get a generic failure. They generate an outfit that also changes the face, because the template that said “change only the clothing” was not theirs to read. They fill the phone with a 5.7 GB pack that was locked in the reference and unexplained here, or they never find on-device at all.

## The experience to build

- The settings screen as 0269 and 0273, including enable, gallery, on-device browse, the four backends, URL, test, find, prompt style, the two toggles, and generation parameters.
- Gallery empty state as 0270. Filled items open, return to the message, or delete.
- On-device list as 0271 without the free-tier lock, with RAM honesty on the large checkpoint. iOS only.
- Expression templates as transcribed, each with a 600-character counter and reset. Remove-background adds a white background, and that phrase stays in the intro so the blank boxes are not the only mention of it.
- Parameter defaults as 0276, reset restores them, and the block is labeled with the backend it affects.
- Review-before-sending shows the filled prompt and lets them edit it once. Auto-generate runs only when the assistant message actually contains an image prompt, and it stays off until they turn it on.
- Persona workflow JSON still overrides only when the backend is ComfyUI.

## Success criteria

- Enable off: no image control on a message. Enable on, backend A1111, URL untested: the button exists and the first failure names the URL.
- Test on a live server says it answered. Find on network fills a URL they can still edit.
- Prompt style empty produces tag-style prompts for A1111. A one-sentence style is what Flux-style backends receive, and the counter stops at 300.
- Each expression template round-trips through reset. Clearing the field restores the captured default, not a blank.
- An outfit generation uses the outfit template, and the face-only template does not mention clothing changes.
- Seed −1 is a new seed every time. A fixed seed repeats.
- Reset to Defaults restores the negative prompt, 20 steps, CFG 7, 512 square, Euler a, Automatic, faces off, tiling off.
- A gallery image opens the chat at the message that made it.
- SDXL at 5.7 GB shows a tight-RAM warning on a 12 GB phone and still downloads if they confirm.
- ComfyUI selected: the workflow controls are the ones that matter, and the A1111 sampler block is marked inactive.
