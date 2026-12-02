# Groups, arena, and the list actions around them

Images: 0192, 0314, 0318, 0319, 0320, 0321, 0322, 0323, 0324, 0325. Home list behavior is file 01. This file is the group room and the race.

## New group (0323, 0324, 0325)

Header: back, **New Group …** truncated, a gold **Pro Feature** pill in the reference (do not ship), an info button, and **Start**. Start is locked, visually a lock, until at least two people are in the room. The subtitle under **Who's in the chat?** says **Add at least 2 to start.**

The invite well: “Tap people below to invite them.” **Add people** is a horizontal row of faces. In the capture, **Mini** and a **+** (someone who is not a saved persona yet, or a model with no face). Tapping a face toggles them into the well. Tapping a person already in the room changes their provider and model; the info sheet says this, and the capture never opens that editor. Build it as a sheet with the same provider and model choice as a solo chat, plus this person’s prompt if they are a persona.

**How they talk**, three radio cards:

- **Take turns** — “Everyone answers in order, one after another.” Selected.
- **Talk when mentioned** — “If one AI names another, that person can jump in.”
- **I choose who speaks** — “Only the person you @mention replies.”

**Save memory on local models** off. “Unload one model before loading the next — helpful when people use different LM Studio, Ollama, or on-device models.”

**About you**

- **Your name (optional).**
- **Scene (optional).**

**More options**, expanded:

- **Reply to you only** off. “Each AI ignores the other AIs — best for smaller models.”
- **Reply at the same time** off. “When more than one AI should answer, stream them together.”

Info sheet **How Group Chat works** (0325):

“Invite at least two AI people into one conversation. Each can use a different model and personality.

Take turns: every AI answers your message in order.

Talk when mentioned: after someone replies, another AI can continue if they were named.

I choose who speaks: use @Name so only that person replies.

Save memory: for local models, unload the previous model before loading the next so phones and PCs with less RAM can still run a group.

Tap a person in the room to change their provider and model anytime.”

**Got it** closes the sheet.

Empty groups on the home tab (0192) are the door to this screen. The overflow’s **New Group Chat** is the same door.

## How this maps onto the engine we have

The turn planner already knows round-robin, mention detection, and reply-to-user-only. The setup screen speaks a different language: Discussion, Independent, Round robin, Dice roll, Topic interest, Complete replies, Live text.

| Reference card | Engine today | Gap |
| --- | --- | --- |
| Take turns | Round-robin | Rename the choice. Keep seating order. |
| Talk when mentioned | Mention detection exists | The setup screen does not offer it as a primary mode. |
| I choose who speaks | @Name matching exists | Not a primary mode. It is stricter than “talk when mentioned”: only the named person, not a chain. |
| Reply to you only | A planner path exists | Not this switch, and not explained as “they ignore each other, good for small models.” |
| Reply at the same time | Live text is a display mode, not parallel speakers | Stream the people who are supposed to answer in this round concurrently, instead of waiting for one to finish before the next starts. |
| Save memory | Not a room switch | Unload the previous local model before the next seat loads. |
| Dice roll, topic interest | First-class in the current UI | Not in the reference’s three cards. Keep them under More, or drop them from the default path so the three cards stay the decision. Do not delete the planner behavior if rooms already use it; hide it behind More so existing rooms still open. |
| Scene, your name | Not on this screen | The scene is the situation. The name is how they are addressed. Both optional. |

Start stays disabled at 0 or 1 person, with the reason on screen, not an error after they tap.

## Arena (0318–0322)

Opened from the list overflow, **Arena mode**.

Header: back, **Arena**, a history icon (clock with an arrow), an info icon.

**Who's racing?** “Add any mix — phone, LM Studio, Ollama, cloud.”

A lane card marked **A** with **+ Add model**. Link **Suggest phone + desktop**.

Mode cards, two columns:

- **Speed race** (selected in 0318) and **Your prompt**.
- **Quick · ~1 min** (selected) and **Full suite**.

A device line: “iPhone · 12 GB RAM · Up to ~7B Q4 (CPU tight).”

**Start quick race** is the primary button when speed race + quick are selected. It is disabled in 0319 while the help dialog is up, and the add sheet shows no runnable model, so the honest rule is: Start stays disabled until at least two lanes have a model.

**Your prompt** (0321, 0322) reveals a **Prompt** field and chips:

- “Explain quantum entanglement to a curious 12-year-old.”
- “Write a haiku about debugging…”
- “Summarize the pros and cons …”
- “Give me a one-paragraph plot…”

Tapping a chip fills the field with the full sentence (0322 completes the first chip). The button becomes **Start compare**.

Info **How Arena works**:

1. Tap Add, choose where the model runs, pick the model.
2. Mix phone and desktop freely in one race.
3. We measure speed and first-word time. You judge answer quality.

**Got it.**

Add model, step **1 · Where does it run?**: **This phone** “No downloads yet,” and **LM Studio** “Connect in Settings,” both disabled in the capture because neither was ready. A ready phone lists downloaded models. A ready server lists that server’s models. Cloud lanes use the connections they have already configured. The subtitle promised Ollama and cloud; the sheet’s first page only shows phone and LM Studio because those are the two places this phone knew about. Further pages should list every connected backend, not a hard-coded pair.

Suggest phone + desktop fills two lanes when both exist, and explains which one it could not fill.

The history icon opens past races: who ran, the prompt, tokens per second, time to first token, and the text. The capture does not open it. Keep the fields that the intro promised (speed and first-word time) plus the answers, because “you judge quality” requires the answers to still be there.

**Share Arena speed results** (settings, file 06) is off unless they opted in. Sharing sends device class, model name, and speed. It does not send the prompt or the answer. The race itself never requires sharing.

Quick versus full suite: the shot does not list the suite’s prompts. Quick is the ~1 minute speed race. Full suite is a longer fixed set of prompts, defined in product when the mode is built, and the button label must say how long it roughly takes the way Quick says ~1 min. Do not invent the suite’s questions in the UI until they are chosen on purpose.

## What this app already does

Group setup and group chat exist, with a turn controller (send, pass, ask, stop) and the planner behaviors in the table. Arena has a database table and no screen. The list overflow does not exist (file 01).

## Felt experience

A group is a room of people they invited, with a plain choice about how conversation works, and Start that wakes up only when the room can actually talk. Arena is a race they can set up in a minute, mixing the phone and the computer, and then believe their own eyes about the answers. The measurements are there so the faster model does not get to pretend it was also the better one.

## Friction

Dice roll and topic interest are interesting and they are not the decision the reference puts first. Someone who wants “they take turns” should not have to translate from “round robin.” Arena without a screen means the only way to compare two models is to hold two chats in their head.

## Human cost

A group on a 12 GB phone loads a second local model and gets killed, because “save memory” was not a switch they could see. They @mention one person and a second person also answers, because “mentioned” and “only the one I named” were the same feature. They never run the small model against the big one, so they keep the big one out of habit.

## The experience to build

- The new-group screen as transcribed, without the Pro pill. Start locked until two people. Info sheet as transcribed.
- Talk modes use the reference’s three sentences. Reply to you only, reply at the same time, and save-memory are the more-options switches. Name and scene are optional and show up in the room.
- Tapping a seated person edits provider and model without removing them. The + adds a persona or a direct model.
- Existing dice and topic-interest rooms still open. Those choices live under More for new rooms.
- Arena as transcribed: lanes, suggest, speed versus prompt, quick versus full, device fit line, disabled Start until two runnable models, chips that fill the prompt, history of results, opt-in anonymous speed sharing that cannot include prompts or answers.

## Success criteria

- Start does nothing visible besides stay disabled at one person, and enables at two.
- Take turns runs the seats in order for one message, then stops until the person speaks again.
- Talk when mentioned lets a later seat jump in only when they were named.
- I choose who speaks with no @name asks them to name someone, and does not run the whole room.
- Reply to you only: each answer addresses the person and does not depend on the other answers.
- Reply at the same time: the seats that should answer stream together.
- Save memory on: the previous local model is unloaded before the next loads, and a group of two different on-device models completes on a tight phone.
- Tapping Mini in the room and choosing another model changes only Mini’s seat.
- Arena Start compare with two models shows both answers, tokens per second, and time to first word. Sharing off means nothing leaves the device. The fit line mentions RAM and the rough model size that is comfortable.
- Suggest phone + desktop fills those two lanes when both are connected, and says which side is missing when one is not.
