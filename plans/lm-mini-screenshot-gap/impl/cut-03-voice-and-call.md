# Cut 3 — Voice you can stay in

State: **implemented**. Not a ledger card. Do not mint a task ID.

Source: [12-priority.md](../12-priority.md) Cut 3, [08-voice.md](../08-voice.md), and the call screen in [04-chat-thread.md](../04-chat-thread.md).

Depends on: Cut 1’s thread, so X can return to the same chat. The header pill already exists as a control that does not open a call. This cut is what Voice opens. Do not start Cut 4 in the same step.

Deferred proof: T159C for voice, Whisper, and call mode on a device.

Owned paths: `apps/mobile/features/voice/screen.tsx`, `apps/mobile/features/voice/settings.ts`, `apps/mobile/features/voice/read-aloud.ts`, `apps/mobile/features/speech/screen.tsx`. All exist. The call view is new under the voice feature, reached from the thread header.

## Voice settings home

- **Behavior:** The screen matches file 08’s top: two ready cards (speaking, listening), auto-read, how I speak, voice packs, the global Kokoro voice, test, recognition language, and how I hear you. The subtitle is “How replies are spoken, and how your voice is understood.”
- **Surfaces:** voice screen.
- **Already exists:** File 08 says Kokoro, Piper, read-aloud, dictation, and Whisper file transcription with playback exist, and that the ready cards, separate recognition language, and this layout do not. Unverified.
- **Check:** A voice-screen test renders both cards from fixture download state. `pnpm test:transcript` is the wrong suite; add the check beside `apps/mobile/features/voice/`.
- **Out of scope:** A subscription in front of ElevenLabs or Grok.
- **Open question:** none.

## How I speak

- **Behavior:** The sheet offers system voice, downloaded voice, PC voice on the paired computer, and ElevenLabs and Grok when the person brings a key. Persona voice can follow global or pick provider, voice, and speed. System voice counts as ready with nothing downloaded.
- **Surfaces:** voice screen and the persona voice fields saved in Cut 2.
- **Already exists:** File 08 says there is no ElevenLabs / Grok / PC-voice choice on this sheet. Unverified.
- **Check:** A voice test with no downloads speaks a test line through the system-voice fake and keeps the speaking card honest. A key field stores a secret through the existing secrets path and never writes the key into the plan or the test snapshot.
- **Out of scope:** Selling a voice. Inventing Adam’s id string. File 08 says the name Adam is enough until the pack manifest is read.
- **Open question:** none.

## Packs

- **Behavior:** English, Español, Français, and 中文 share one Kokoro download of about 400 MB. Deutsch and Русский are Piper downloads of about 34 MB each. Deleting a shared pack says which languages go with it. Test Voice speaks at the current speed.
- **Surfaces:** voice screen.
- **Already exists:** File 08 says the six-language list with the shared-download note is missing. Kokoro and Piper for English, German, and Russian are claimed, and the product copy also names Spanish and French. Unverified.
- **Check:** A voice test marks Español, Français, and 中文 ready when the English Kokoro fixture is present, and offers Piper for German.
- **Out of scope:** Downloading a real pack in the fixture test. The fixture labels itself fixture.
- **Open question:** none.

## Recognition language and hearing

- **Behavior:** Recognition language is independent of the speaking voice. Ship the system recognizer’s language list, including the labels file 08 actually shows through German. How I hear you is the built-in recognizer or on-device Whisper. If no Whisper file is present, listening uses the system recognizer and the note says so.
- **Surfaces:** voice screen and speech screen.
- **Already exists:** File 08 says a separate recognition language is missing. Unverified.
- **Check:** A voice test sets English (US) recognition and a German speaking voice together, and shows the fallback note when the Whisper fixture is absent.
- **Out of scope:** A five-language subset presented as the whole list.
- **Open question:** The captured list continues below German. Do not invent those rows. Use the platform list, and show the labels that were visible.

## Timing

- **Behavior:** Auto-send, continuous conversation, speech speed, pause before send, and listening limit. The collapsed section is “Speed, timing & models.” The capture’s 84 second pause is a value the slider can reach, not the default. The slider shows the chosen seconds. Delete Kokoro and delete the selected Whisper model are destructive and say what will disappear.
- **Surfaces:** voice settings.
- **Already exists:** File 08 says the pause-before-send and listening-limit pair are missing. Unverified.
- **Check:** A voice test ends an utterance only after the chosen silence, and restarts the mic when the listening limit is reached.
- **Out of scope:** Treating 84 seconds as the recommended default.
- **Open question:** none.

## Call

- **Behavior:** The header Voice control opens a setup sheet until a speaking voice is ready. The sheet’s copy is file 04’s: download a voice, or use the phone’s built-in voices. **Not now**, **Continue**, **Voice settings**. The call is a listening screen with the mic, “I'm listening — take your time,” and X. X returns to the same thread and keeps the transcript. Continuous conversation on and auto-send off: listen, show text, wait for send, read the reply, listen again. Auto-send on sends when the utterance ends. The orange recording mark is the system indicator. Do not draw a fake one.
- **Surfaces:** new call view under the voice feature; thread header from Cut 1.
- **Already exists:** File 08 says there is no call mode with the continuous loop. Unverified.
- **Check:** A voice test walks one loop with a fake recognizer and a fake read-aloud, and asserts X pops to the same conversation id.
- **Out of scope:** Dictation on the composer mic. That stays Chat mode.
- **Open question:** none.

## Transcription ladder

- **Behavior:** The transcription page is the six accuracy rows in file 08, the help dialog that names Tiny, Base or Small, Large v3 Turbo, and full Large v3 in the same breath, and **Your transcripts** with playback. The attach-sheet transcribe from Cut 1 uses the selected rung.
- **Surfaces:** `apps/mobile/features/speech/screen.tsx`.
- **Already exists:** File 08 says Whisper file transcription with playback exists, and the ladder with this help text does not. The empty-state sentence is cut off in the capture (“Nothing…”). The empty state is “no transcripts yet,” which file 08 already chooses. Unverified.
- **Check:** A speech-screen test lists the six friendly names, opens the help text, and plays a fixture transcript. `pnpm test:composer` still inserts text from the selected rung.
- **Out of scope:** Showing only the word “tiny” in the list.
- **Open question:** none. The cut-off empty sentence is already decided by file 08.
