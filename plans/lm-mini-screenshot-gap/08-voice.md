# Voice, the call, and transcription

Images: 0211, 0212, 0202, 0203, 0278, 0279, 0280, 0281, 0282, 0283, 0284, 0285, 0286. The call screen’s chrome is in file 04. This file is the setup behind it.

## Voice settings, top (0278)

Subtitle: “How replies are spoken, and how your voice is understood.”

Two ready cards: **Speaking Available** (green check) and **Listening Whisper** (green check).

**Speaking**

- **Auto-read responses** on. “Automatically read new assistant messages aloud.”
- **How I speak** — “Downloaded voice / Natural voices you download. Works without internet.” Opens 0279.
- **Voice packs** — “1 of 6 languages ready.” Opens 0280.
- **Kokoro Voice** — Bella, in this global screen. The persona can override it (Adam in file 02).
- **Test Voice** — “Hear a short sample with your current settings.”

**Listening**

- **Recognition language** — English (US). “Used for the text mic and Voice Call. Can differ from spoken reply language.”
- **How I hear you** — Whisper. “Offline model — usually more accurate.”

## How I speak (0279)

- **System voice** — “Your phone's voices — ready now.”
- **Downloaded voice** — selected.
- **PC voice** — “Use a voice model on your computer via Share with phone.”
- **ElevenLabs** — “your API key · cloud voices.” Pro in the reference. Here it is an optional key, like any other cloud provider.
- **Grok** — “your xAI API key · cloud voices.” Same.

Persona voice provider (0202) repeats the choice with **Use global voice settings** at the top, Kokoro checked, and ElevenLabs / Grok pointing at Settings → Voice.

Persona Kokoro list (0203): “Use global voice setting / Voice used when this persona speaks (voice chat / read aloud).” Rows with voice names and ids: **Alloy** `af_alloy`, **Bella** `af_bella`, **Nicole** `af_nicole`, **Sarah** `af_sarah`, **Sky** `af_sky`, **Adam** (the id is cut off; do not invent the id string — the on-screen name Adam is enough until the pack’s manifest is read).

## Packs (0280)

“English, Spanish, French, and Chinese share one Kokoro download (~400 MB). German and Russian use smaller Piper voices (~34 MB each).”

- **English** checked. “11 Kokoro voices · Kokoro · Voice ready,” with a trash icon.
- **Español** — Kokoro, shared ~400 MB, Download.
- **Deutsch** — Piper, ~34 MB, Download.
- **Français** — Kokoro, shared ~400 MB.
- **Русский** — Piper, ~34 MB.
- **中文** — Kokoro, shared ~400 MB.

Downloading English, Español, Français, or 中文 is one shared Kokoro file. Trash on English warns that the shared file also serves the other Kokoro languages they installed.

## Listening details (0281, 0282, 0283, 0284)

- **Listening model** — “Tiny · ~110 MB · Ready,” with an info button. Note: “Falls back to system speech if the model is not downloaded.” The word “speech” here means the phone’s recognizer, not the speaking voice. The how-I-hear sheet makes that clear.
- **Auto-send after speech** off. “Automatically send message when speech recognition ends.”
- **Continuous conversation** on. “Automatically start listening after response is read aloud.”
- **Speed, timing & models**, collapsed by default. “Optional fine-tuning — defaults work for most people.”
- Expanded (0284): **Speech Speed** 1.3x. **Delete Kokoro model**, destructive. **Pause before send** 84 s, “How long to wait after you stop talking.” **Listening limit** 60 s, “Longest stretch before the mic restarts.” **Delete selected Whisper model**, destructive.
- Quick tip: “For a more natural voice, download a language under Voice packs. System voice works right away.”

84 seconds is a long pause. Record it as the value in the capture, not as a recommendation. A kinder default is a few seconds, with the slider able to reach the long value for people who think while they talk. Say the chosen seconds next to the slider so 84 is a choice they can see.

Recognition language (0282): “Used for the text mic and Voice Call — can differ from spoken replies.” Visible rows: Arabic (Saudi Arabia) `ar-SA`, Chinese (Simplified) (China) `zh-CN`, Dutch (Netherlands) `nl-NL`, English (UK) `en-GB`, English (US) `en-US` checked, French (France) `fr-FR`, German (Germany) cut off. The list continues. Ship the system recognizer’s language list, with these labels, not a five-language subset.

How I hear you (0283): **On this device** “Built-in recognition — quick and simple,” or **On-device Whisper** “Offline model — usually more accurate,” checked.

## The call (0211, 0212, plus these toggles)

Setup sheet copy is in file 04. The running call is a listening screen. With continuous conversation on, the loop is: listen, (optionally auto-send), they speak a reply, read it aloud, listen again. Auto-send off means the recognized text lands in the composer for them to send. Pause before send is the silence that ends an utterance. Listening limit restarts the mic so a long hold does not become one endless recording.

X leaves the call and keeps the transcript. The orange status-bar dot is the system recording indicator; we do not draw a fake one, and we do not hide the real one.

## Transcription (0285, 0286)

“Turn voice memos and audio files into text — privately, on your device.”

Ready card: **Ready to transcribe**, “Fastest · ~110 MB.”

**Accuracy**, with a Help icon. “Bigger models hear better but take more space. Start with Balanced.”

| Row | Meaning on screen | Size | State in the capture |
| --- | --- | --- | --- |
| Fastest | Quick results for short, clear audio | ~110 MB | Downloaded, selected |
| Balanced | Good everyday pick — recommended | ~200 MB | Download |
| Accurate | Better with accents, quiet audio, and longer clips | ~610 MB | Download |
| Very accurate | High accuracy — needs more storage | ~1.8 GB | Download |
| Best quality | Top quality without the full Large download | ~800 MB | Download |
| Maximum accuracy | Highest accuracy — slowest and heaviest | ~3 GB | Download |

Help dialog **Why bigger models?** (0286): “Larger Whisper models usually produce more accurate transcripts — especially with accents, quiet audio, background noise, and uncommon words. They also need more storage and run slower on your device.” Then: “Tiny is fine for short, clear speech. Base or Small is a better fit for longer files. Large v3 Turbo is the fastest/smallest of the big models (pruned Large v3). Full Large v3 is the most accurate, but also the heaviest.”

Map the rows to those names in the help text, and also show the friendly row name in the list. Do not show only “tiny” in the list; the capture doesn’t.

**Your transcripts** begins at the bottom of 0285 and is cut off (“Nothing…”). The empty state belongs here: no transcripts yet, and files they have transcribed stay playable. The voice screen in this app already keeps audio playable after transcription; this settings page is the library of those files, with the model ladder above it.

The attach-sheet transcribe (file 04) uses the model selected here.

## What this app already does

Kokoro and Piper for English, German, and Russian (and the product copy also names Spanish and French), read-aloud, dictation, and Whisper file transcription with playback. There is no call mode with the continuous loop, no separate recognition language, no pause-before-send and listening-limit pair, no six-language pack list with the shared-download note, no accuracy ladder with this help text, and no ElevenLabs / Grok / PC-voice choice on a “how I speak” sheet.

## Felt experience

Speaking and listening are two ready lights they can trust. They can talk to the chat with the phone down, in the language they speak, while the character answers in another voice and another language. A voice memo becomes text on the phone, and they can pick a heavier ear when the light one mishears.

## Friction

A mic on the composer is dictation. The reference’s Voice pill is a conversation. Mixing them makes the call feel like a button that might send. The pack list explains a non-obvious fact — four languages, one download — that a flat “download English” button never will. The accuracy ladder without the help dialog looks like six adjectives; with it, they know Tiny versus Large.

## Human cost

They hold the phone because they are afraid auto-send will fire mid-thought. They download German and English as if they were the same kind of file and run out of space. They transcribe a noisy memo with Tiny, get a bad transcript, and never learn that a larger model was the remedy. They cannot use a key they already pay ElevenLabs for, even though the rest of the app is “your own keys.”

## The experience to build

- Voice settings as 0278–0284, including the two ready cards, auto-read, how I speak, packs, test, recognition language, how I hear you, listening model, auto-send, continuous conversation, and the collapsed timing section.
- Packs as 0280, including the shared Kokoro explanation and Piper for German and Russian. Deleting a shared pack says which languages will go with it.
- Persona voice can follow global or pick provider, voice, and speed.
- System voice works with nothing downloaded. PC voice uses the paired computer. ElevenLabs and Grok appear when the person brings a key, with no subscription of ours in front of them.
- The call uses these toggles. Setup sheet only until a speaking voice is ready (system voice counts as ready).
- Transcription page as the ladder, the help dialog, and a list of transcripts with playback. The composer’s transcribe action uses the selected rung.
- Fallback: no Whisper file means listening uses the system recognizer, and the note says that before they discover it by accident.

## Success criteria

- With nothing downloaded, system voice speaks a test line and the ready card for speaking is still honest.
- Downloading English marks Español, Français, and 中文 as the same ~400 MB file, not three more. German offers a ~34 MB Piper download.
- Auto-read on reads a new assistant message in the persona’s voice when the persona has one, otherwise Bella (the global pick).
- Recognition language English (US) and a German speaking voice can be set at the same time.
- Continuous conversation on, auto-send off: the call listens, shows text, waits for send, reads the reply, and listens again. The  listening-limit restarts the mic at the chosen duration.
- Pause before send at the slider’s value ends the utterance only after that much silence.
- Delete Whisper removes Tiny and the listening card falls back to the system recognizer with the note visible.
- The accuracy help names Tiny, Base or Small, Large v3 Turbo, and full Large v3 in the same breath as the six rows.
- A transcribed file remains in Your transcripts and can be played.
- Test Voice speaks the current speed (1.3x in the capture) so the slider is audible.
