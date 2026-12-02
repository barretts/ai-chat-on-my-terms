# Data, tools, and the Apple edges

Images: 0231, 0287, 0288, 0289, 0290, 0291, 0292, 0294, 0295, 0296, 0297, 0298, 0299, 0300, 0301, 0302, 0303, 0304, 0305, 0306, 0307, 0308, 0309, 0310, 0311. Export of one chat is file 04. The settings map is file 06.

Several of these rows open a paywall in the reference. The sheet’s illustration and the three checkmarks are the spec. The price is not.

## Data rows (0231, 0295)

- **Cloud Backup** — “Encrypted backup & restore.” Sheet (0294): a cloud between “This phone” (locked) and “New phone.” **Back up your chats, privately.** Checkmarks: chats are encrypted on the phone with your passphrase before upload; not even we can read them; restore on a new phone with the passphrase. Build this only as optional, passphrase-encrypted, and unnecessary for chatting. Do not tie it to a subscription or to Sign in with Apple. Until a real backup exists, the row should be absent rather than opening a picture of a cloud.
- **Analytics** — “Usage stats, tokens & model insights.” Sheet (0296): **282 messages**, **1.1 s first token**, bars for Qwen 3.5, Gemma 4, Ministral. “See how your models really perform.” Speed, first-token time, and token counts for every model; spot the fastest at a glance; saved on this device. The reference says “saved privately to your account, so they follow you to a new device.” Keep the stats on this device. Syncing them is the backup feature’s job, not a reason to create an account. Arena’s anonymous sharing is a different switch and stays opt-in.
- **About you** — “Your name and what the AI should know about you.” Screen (0297): “Saved on this device and sent with every chat, so you don't have to introduce yourself each time.” **Your name.** **About you**, 0/1500. This is a single blurb, not the memory list. It is included in new chats until they clear it. 1500 is the cap on screen.
- **Memories** — “Remembers you across chats.” Sheet (0298) shows a bubble, “I'm vegetarian and I live in Lisbon.” **Chats that remember you.** Tell it once; every new chat already knows; stored on this device; see, edit, or delete any memory. The memory screen already does the last part. The gap is the promise on the sheet: a fact said once can be offered back later, and they can find that fact and remove it. The example sentence is an illustration, not a default memory.
- **App Lock** — “Require Face ID or PIN after the app is closed.” Sheet (0299): **Keep your chats private.** Locks when you leave, opens with Face ID or PIN; someone else sees a lock, not chats; choose how soon it locks again, right away or after a few minutes. The feature exists in the app today behind a billing gate. Remove the gate. The grace choices in the public inventory (immediate, 15 seconds, 1, 5, 15 minutes, an hour) fit “right away or after a few minutes.” PIN stays on the device.
- **Storage** — “See what takes up space and clean it up.” Sheet (0300): **Know what fills your device.** Space used by chats, models, images, and files; clean leftovers and temporary files in one tap; pick exactly what to delete, biggest first. This is a real screen, not only a sheet. The sheet is the pitch. The screen is a list sorted by size, with multi-select delete and a single “temporary files” action that does not touch chats or models.
- **Export All Chats** — “Download all conversations as a ZIP file.”
- **Import Chats** — “Import LM Studio chat exports (.md or .zip).”

Export-all and import are everyday data, not Pro. One chat’s richer formats are file 04. The ZIP is every conversation, in the same formats the person can read later (at least markdown plus the JSON that round-trips). Import accepts the LM Studio markdown and zip the row names, and says what it could not read, without failing the whole archive for one bad file.

## Tools (0303, 0304)

**Tools Calling.** The title has that slightly odd grammar; use **Tool calling** in our chrome. The sections matter more than the title.

- **Enable Tool Calling & MCPs** on. “Allow AI to search web and call MCPs.”
- **Built-in tools.** **Web Search** off, “Web search disabled for all chats,” with a globe. **SearXNG** off, “Add a SearXNG URL to enable,” with a pencil.
- **Integrated MCPs.** “No integrated MCPs configured.” **+ Add Manually** and **Import mcp.json**.
- **Ephemeral MCPs.** “No ephemeral MCPs configured.” **+ Add HTTP MCP Server.** **Browse Example MCP Servers.**
- **Tool call limit.** **Unlimited Tool Calls** on. “No limit on MCP tool call iterations.”
- **Structured Output** off. “Force JSON response format.”
- **Reasoning Mode** Off. “No reasoning traces.” This is the same reasoning control as parameters, shown here because tools and thinking interact. One value, two doors, and changing either updates the other.
- **Tool Calling Guide** and **SearXNG Setup Guide**.

Integrated means configured and kept (including names imported from an mcp.json). Ephemeral means an HTTP server for this session’s kind of use: a URL they do not have to keep forever. The shot does not open the add forms. Each form needs a name and a URL, and ephemeral HTTP needs optional headers. Do not add a marketplace. “Browse examples” can be a short doc page, not an installer.

Web search off is the default. Turning it on uses the provider they configured (their own SearXNG, or a hosted search if they have pointed at one). The composer Search pill (file 04) follows this switch. There is no separate “premium search” product.

Unlimited off should ask for a number. The capture only shows the on state. A finite cap exists so a confused tool loop cannot run all night; unlimited is a choice, default on as in the shot only if a single runaway loop is still visibly stoppable from the thread. The thread’s Stop must cancel a tool loop either way.

## Live Activity (0302)

Sheet over the advanced list. A lock-screen mock: **Replying**, 15%, the time, “LM Mini is writing a reply…”, a progress bar. **Replies keep going when you leave the app.** Switch apps or lock the phone and the reply continues; watch progress on the Lock Screen and Dynamic Island; get a heads-up when the answer is ready.

This is an iOS activity. Android and desktop do not fake a Dynamic Island. They do keep generating when the window is backgrounded, and they notify when the answer is ready, if the person turned the row on. Default off, because a notification is an interruption.

## Widgets (0287)

“Configure home-screen widgets. They update when you use the app.”

**Background prompt.** “Runs every few hours in the background. The result shows on the main LM Mini widget.” A text area, placeholder **Background Prompt**, and **Save**.

**News widget.** “News briefing,” Pro in the reference. “Upgrade to Pro to power the News widget with your own prompt.” A **News topic prompt** field, **Save**, **Refresh**, and **Latest on widget** / **never** / **No content yet.**

Both widgets are prompts plus a result, not two products. Background is “run this on a schedule and show the latest answer.” News is the same shape with a topic and a manual refresh. Skip the upgrade copy. If background execution is not available on a platform, say the widget updates when the app is opened, which is already the page’s first sentence, and do not pretend a timer ran.

## Apple Watch (0288)

“These apply on the watch as soon as the iPhone can reach it.”

- **Show personas** on. “The persona row on the watch home screen. Off removes that row completely.”
- **Assistant bubbles** on. “Assistant replies sit in a bubble. Off lets them run the full width of the watch.”

iPhone-only. The watch app itself is not in the screenshots. These two switches are the whole captured contract: a persona row, and bubbles versus full width. Do not design a watch client from this file alone.

## Siri and Shortcuts (0289–0292)

Intro: “Use Siri and Shortcuts.app with LM Mini — voice search, chat, and automations.”

**Voice commands.** “Say ‘Hey Siri, ask LM Mini’. Siri asks what to send, then speaks the model’s answer. LM Studio on the LAN or a cloud API can reply without opening the app. On-device models open Mini briefly; Siri still reads the reply.”

**Search the web by voice.** Ask Siri to search; the app uses the active provider, runs a real web search, and reads the answer. Before you start: enable web search, or configure SearXNG and a tool-capable model, or pick a cloud provider. The Pro-versus-local split in the shot collapses to “search has to be configured,” matching the tools screen.

**Build in Shortcuts.app** steps, and a sample URL. Our URL scheme replaces `lmmini`.

**Sample Shortcuts**, each with an open-in-Shortcuts icon:

- **Search with LM Mini** — “Siri dictation → web search → spoken answer via your provider.”
- **Voice chat with LM Mini** — “Opens hands-free voice mode — mic ready, AI speaks back.”
- **Ask LM Mini (on-device)** — “Voice → local model → spoken answer. Action Button friendly.”
- **Summarize Safari article** — “Share Sheet from Safari → 3 bullet summary.”
- **Translate clipboard** — “Lock-screen widget tap → translate + replace clipboard.”
- **Morning news brief** — “Daily 7AM automation → spoken news brief in your TTS voice.”

**Build your own.** Actions to drag: Ask, Start Voice Chat, Search, Summarize, Translate, Generate News Brief.

**URL scheme.** “In any Shortcut, add an Open URLs action with one of these templates. The result is copied to the clipboard so the next step can use Get Clipboard.”

Visible templates, with `lmmini` where the reference wrote it:

- `/search` — `lmmini://shortcut/search?query=YOUR_QUERY&speak=1`. “Web search via Pro Search or SearXNG. `speak=1` reads aloud (default).”
- `/voice` — `lmmini://shortcut/voice?onDevice=0&prompt=YOUR_PROMPT`. “Open voice chat. `persona=` and `conversationId=` optional.”
- `/ask` — `lmmini://shortcut/ask?prompt=YOUR_PROMPT&onDevice=1&speak=1`. “One-shot prompt. `onDevice=1` forces local. `speak=1` reads aloud.”
- `/summarize` — `lmmini://shortcut/summarize?text=TEXT&style=bullets`. “style: bullets | paragraph | tweet.”
- `/translate` — `lmmini://shortcut/translate?text=TEXT&to=Spanish`. “Free-form target language.”
- `/news` — `lmmini://shortcut/news?topics=ai,science`. “Refreshes the News widget.”

Each card has a copy button. Footer: **Full Shortcuts documentation** and **Open Shortcuts app**.

Use one scheme owned by this app, keep the paths and query names, and replace the brand in the sample titles. `speak` defaults to on for search only where the card says default; the other cards show the query explicitly. `style=tweet` means a short post length, not a network. News refresh updates the widget text and does not require a store purchase.

On-device ask may open the app briefly, as the voice-command card says. LAN and cloud can answer without leaving Siri. That distinction should be true, because it is the whole point of the card.

## Feature requests (0309, 0310, 0311)

**Feature Requests**, with **5 left** in the corner (a rate limit in their community). Tabs **Popular**, **My Requests**, **Completed**. Fab **+ Submit Idea**.

Popular rows have a vote count, status chips, a type chip, a title, a body, and a comment count. Visible: **Chat sync** (Testing, New Feature, 11, 14 comments, iCloud), **Voices Marketplace** (Under Review, 7), **apple watch** (Testing, 4, 16 comments), **need a tutorial video** (Pending, Other, 2), **background process** (In Progress, cut off).

Completed is mostly bug reports: “Error: not found,” a story-turn error, “Failed to load models: 502,” “Pro Search is temporarily unavailable,” each with 1 vote, a log note, and sometimes **Admin replied**.

Submit: **Title** required 0/100, **Description** required 0/500, **Category** default **New Feature**, **Your name** optional, **Attachments** 0/3, Cancel, Submit.

This is their public board. It is not a gap in the chat experience. A support row can open mail or a feedback form with a title, a description, and an optional attachment, on device, without votes, comments, or a “5 left” quota. Do not build the board to match the screenshots. The statuses (Testing, Under Review, Pending, In Progress, Completed) are theirs.

Changelog, privacy, terms, rate-on-the-store, and docs links stay in the footer area of settings (file 06). They are links, not features to invent.

## What this app already does

Memory facts, app lock (gated), import/export claims, tool settings, widget snapshot publishing, and a remote/sync stack that is not the everyday UI. There is no About you blurb, no storage cleaner, no backup wizard, no analytics chart, no Shortcuts catalog, no Watch switches, and no widget prompt editor. Live Activity as a lock-screen progress UI is not in the mobile feature list.

## Felt experience

Data screens answer “what does the app know about me, and can I take it with me.” Tools answer “what may the model do besides talk.” The Apple edges answer “can I reach this from the watch, the home screen, and Siri without learning a second app.” None of them should feel like a shop.

## Friction

Memories, about-you, and the group scene are three different “who I am” boxes. The reference splits them on purpose: a 1500-character blurb sent every time, a list of small facts they can delete one by one, and a scene that belongs to one room. Folding all three into one memory list makes deletion scary and inclusion vague. Tools folded into a single “enabled” switch hide SearXNG’s URL, which is the thing that makes search theirs.

## Human cost

They tell the model their name in every chat because nothing sends it for them. They cannot see that models and images, not the chats, are what filled the phone. They turn on search and it silently uses someone else’s service. They dictate to Siri and the app cannot answer unless it is already open, even when LM Studio is awake on the desk.

## The experience to build

Build About you, the memory promise, app lock without a paywall, storage, export-all, and LM Studio import. Build the tools page as sectioned above, with one reasoning value shared with parameters. Build widgets, the two Watch switches, and the Shortcuts/URL catalog on iOS, with our scheme and our name. Keep generating in the background when Live Activity is on, with a lock-screen activity on iOS and a completion notification elsewhere.

Leave the public feature board, the store, and the account-backed analytics sync unbuilt. Analytics on device is worth doing because the sheet’s chart answers “which model is actually fast here.” Backup stays absent until the encryption story is real.

## Success criteria

- About you at 1500 characters is included in a new chat’s context and disappears from the next chat when cleared. It does not create a memory row by itself.
- A remembered fact can be opened, edited, and deleted, and a deleted fact is not sent again.
- App lock on: leaving the app shows a lock, Face ID or PIN opens it, and a wrong PIN does not reveal the list. Turning it off requires the PIN.
- Storage lists chats, models, images, and files, biggest first. Temporary cleanup removes temps and not models. Deleting a model there is the same as deleting it in the catalog.
- Export all produces a ZIP they can unzip and read. Import of an LM Studio markdown export creates chats, and a bad file is named.
- Web search off: the composer Search pill does not claim search will run. SearXNG on with a URL: a search uses that URL and no other.
- Import mcp.json adds integrated servers. An ephemeral HTTP server can be added and removed without touching the imported ones. Stop aborts a tool loop even when unlimited is on.
- Structured output on asks the model for JSON and surfaces a failure when the reply is not JSON.
- The background widget shows the latest result of its prompt after the app has run, and never shows the prompt itself as the result.
- Watch toggles change the persona row and the bubble width the next time the phone reaches the watch.
- The `/ask` URL with `onDevice=1` uses a local model, `speak=1` reads the answer, and the result is on the clipboard for the next Shortcut action.
- Siri search does nothing stealthy when search is unconfigured; it says to turn search on.
- No screen in this set shows a price, a FREE badge, or a Pro lock.
