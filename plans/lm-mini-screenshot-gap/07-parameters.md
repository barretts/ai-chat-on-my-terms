# Model parameters

Images: 0245, 0246, 0247, 0248, 0249, 0250, 0251, 0252, 0253, 0254.

## The screen

**Model Parameters**, with an info icon that opens the quick guide (0253).

**Set params for**: a segmented control. In the capture the left segment is **Apple Intelligence** with a Pro badge, and the right is **Global**. The left segment is “the selected model,” whatever it is. The reference locks per-model presets. This product should not. Global is the default tab when they have not selected a model worth a preset. The selected model’s name replaces Apple Intelligence.

The paywall (0246) is titled “Param presets is a Pro feature” and says free users stay on the global defaults. Ignore the price, the yearly-versus-monthly cards, lifetime, and Restore. The behavior to build is the opposite: per-model presets are normal, and Global remains the fallback.

## Knobs, with the values on screen

**Reasoning Mode**, dropdown **Off**. Menu (0247): **Off**, **Low**, **Medium**, **High**, **On**. Help: “Turns thinking on or off. Not all models support Off.”

**Token Limits**

- **Max Output Tokens** 5120. Editing uses a numeric keypad (0248). “How long a single reply can be.”
- **Context Length** shown as **4.0K** on the Global tab, and the slider can sit at **108K** (0249). “How much context the model can use for chat and when loaded in LM Studio. Higher uses more memory / VRAM.”

**When context is full** (Pro badge in the reference). “Keep chatting by fitting history into 90% of the loaded context. Compact writes a summary you can reuse if the server session is lost.” Segmented **Stop** | **Roll** | **Cut middle**. Stop is selected in 0245 and 0249. Help under Stop: “Show an error when the prompt is larger than the model context.”

The other two are named but not given their own paragraph in the capture. Specify them as follows, and label them as definitions rather than as copied sentences:

- **Roll** drops the oldest turns until the prompt fits, keeping the system prompt and the latest exchange.
- **Cut middle** keeps the start and the recent turns, and drops the middle.

**Compact** on the thread (file 04) is the manual version of the 90% summary. The policy here is what happens automatically on the next send.

**Generation Parameters.** The Global values visible while the Apple Intelligence tab is selected may be that preset, not the app’s shipped global. Temperature is **0.05** in 0245 and 0250, while chat settings said the global temperature was **0.5**. Do not “fix” that contradiction by picking one. The UI must show which layer the number comes from (file 05’s inheritance, and the how-params sheet below). A temperature of 0.05 is legal.

- **Temperature** — “Lower = more careful; higher = more varied.”
- **Top P** 0.90 — “How wide a range of word choices. Lower = more focused.” (The on-screen sentence is slightly longer and cut the same way in 0250.)
- **Top K** 40 — “How many word choices. Lower = safer and more predictable; 0 = no limit.”
- **Min P** 0.05 — “Ignores very unlikely word choices. Higher = safer.”
- **Repeat Penalty** 1.10 — “1.0 = off.”
- **Frequency Penalty** 0.00 — “Cuts down on words the AI uses too often.”
- **Presence Penalty** 0.00 — “Pushes the AI to bring up new topics instead of reusing old ones.”

**Model Loading Config**

- **Eval Batch Size** 2048 — “How much text is processed at a time while loading.”
- **Num Experts** **Auto** — “Only for mixture of experts models. Leave blank unless you know you need it.” Auto and blank are the same idea: don’t force a number.
- **Flash Attention** on — “Speeds up the model and can use less memory. Keep on unless something breaks.”
- **Offload KV Cache to GPU** on — “Uses the GPU to remember the chat more efficiently. Keep on if you have a GPU.” The row is truncated on 0251; 0254 completes the sentence.
- **Resize images for physical batch** — from the guide, not a separate row photo. “LM Studio, Ollama, Jan, Unsloth, oMLX, and on-device models keep a physical batch of 512 tokens. A full-size photo can take 560 or more vision tokens. When this is on, Mini measures the photo and shrinks it so it stays under that.” The sentence is cut at the end of 0254. The behavior is: measure, shrink, stay under the 512-token physical batch. Say when a photo was shrunk.

## How params apply (0252)

“The most specific layer that is on wins. Chat-level overrides (if you set them in a conversation) still sit on top.”

- **Global** — defaults for models without a preset. What the app ships with.
- **Selected model** — changing knobs on that tab saves a preset for that model only. **Use Global params** removes the preset.
- **Persona** — if the persona has a preferred model, **Use custom params** overrides that model’s preset, or Global, while the persona is active.

Chat settings (file 05) are above all of these.

## Quick guide (0253, 0254)

The info icon sheets the same knobs in prose.

- Reasoning off is faster and has no thinking trace. On, or a level, asks the model to work step by step. Not every model supports off.
- **Keep thinking in context**, a control mentioned in the guide and not given its own row in the form shots. Off “sends LM Studio only the earlier answers, so long thinking doesn't fill the context. Replies may start a little slower.” On keeps the trace in the window. Ship it next to Reasoning, default off.

The rest of the guide repeats the knob help above, through resize-images.

## What this app already does

Chat settings already collect sampling numbers and talk about scope. There is no single parameters screen with reasoning levels, a context-full policy, loading config, a how-params sheet, and a guide written like this. Compact-as-summary does not exist (file 04).

## Felt experience

The knobs are in one place, each with a sentence a person can believe, and a map of which layer is speaking. When the window fills, they have already chosen whether the app stops, forgets the oldest, cuts the middle, or summarizes. Thinking can be on without silently eating the whole context.

## Friction

Numbers without a layer badge feel like they changed “the model” when they changed one chat. A context slider that only errors when full feels like a crash. The guide is how the reference apologizes in advance for Top K and Min P; hiding those behind Advanced is fine, burying them with no sentence is not.

## Human cost

They raise context to 108K, the computer starts paging, and nobody told them it costs VRAM. They turn reasoning on, the trace fills the window, and the character loses the plot. They wanted the careful 0.05 preset on one model and the 0.5 default on everything else, and a single global number cannot say that.

## The experience to build

- A parameters screen with Global and the selected model as tabs. Persona custom params live on the persona, and the how-params sheet explains all three plus chat.
- Every knob above, with the help sentence, including reasoning levels, context-full policy, keep-thinking, loading config, and image resize.
- Use Global params clears a model preset. Chat overrides still win and stay visible in chat settings.
- Stop shows an error they can act on (compact, roll, or cut). Roll and cut middle do what this file says and tell them, once, that earlier turns were dropped. Compact writes a reusable summary.
- Changing context warns, in the existing help sentence, that higher uses more memory. Do not add a second scolding.
- Flash attention and KV offload default on, with the “keep on unless it breaks” framing. Num experts stays Auto.

## Success criteria

- Global temperature and the selected model’s temperature can differ, and chat settings show which one this chat inherited.
- Use Global params on a model removes its preset and the tab matches Global.
- A persona with custom params overrides that model only while the persona is active.
- Context policy Stop, with a prompt over the limit, shows the error and does not send.
- Roll drops oldest turns and sends. Cut middle keeps the opening and the latest turns. The transcript makes the omission visible once.
- Compact produces a summary that survives a lost server session and is what the model sees, together with the continuation marker from file 04.
- Reasoning On with keep-thinking off does not send the trace as context, and the reply can still be slower.
- A photo over the physical batch is shrunk when resize is on, and the thread notes that it was shrunk.
- Max tokens accepts 5120 from the keypad. Context shows both a short label (4.0K) and the slider’s real value (108K).
