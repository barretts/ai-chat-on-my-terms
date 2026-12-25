# UI affordance and feedback audit, 2026-12-25

Asked for by the owner after using the phone build: many controls do not look tappable, some "Edit" controls appear to do nothing, buttons should look like buttons, and every action should give feedback, including when it fails.

This began as a findings document. The repair that followed on the same day is recorded in the last section.

## How it was done

- **Run:** the Debug build on the "AI Chat Apple Model Check" simulator (iPhone 18 Pro, iOS 27.0), driven with `idb`. Each screen was screenshotted and its accessibility tree dumped, so what looks like a button could be compared with what is one. "Does nothing" findings were confirmed by tapping and comparing the screen before and after.
- **Read:** every `.tsx` under `apps/mobile` (tests excluded) was scanned for button styling, optional or empty handlers, and caught errors that show nothing.
- **Screens walked:** chat list, thread, thread menu, title card, message tools, edit-message dialog, Chat Settings (top), Personas, Settings (whole page), Memory, Library, Tools, Voice settings, Image generation, Files, Import & export, Group setup, Models (On this phone).
- **Not walked:** Arena, Storage, Analytics, App Lock, Transcription, Siri & Shortcuts, Remote Access, onboarding, appearance and themes, the file editor, Add Server and the connection editor, Connected models, voice mode, dark mode, the wide layout, and the lower part of most long pages. Findings there come from code only, or are missing.

## The one cause behind most of it

`NativeButton` (`packages/ui-native/primitives/src/native-button.tsx`) passes its props to a react-native-paper `Button` and sets no default `mode`. Paper's default is `text`: no border, no fill, only coloured bold text. A button looks like a button only where the caller remembered to write `mode="outlined"` or `mode="contained"`.

**300 of the 412 buttons in the app's screens are text-style** (273 with no `mode`, 27 with `mode="text"`).

| File (under `apps/mobile/`)                        | Text-style | All buttons |
| -------------------------------------------------- | ---------- | ----------- |
| `features/personas/stage-panel.tsx`                | 25         | 27          |
| `features/history/screen.tsx`                      | 17         | 19          |
| `features/connections/screen.tsx`                  | 17         | 18          |
| `features/library/screen.tsx`                      | 16         | 17          |
| `features/speech/screen.tsx`                       | 15         | 20          |
| `features/memory/screen.tsx`                       | 15         | 17          |
| `features/models/screen.tsx`                       | 12         | 18          |
| `features/media/image-screen.tsx`                  | 12         | 13          |
| `features/models/local-models.tsx`                 | 11         | 16          |
| `composition/chat/screen.tsx`                      | 11         | 14          |
| `features/personas/screen.tsx`                     | 10         | 18          |
| `features/tool-settings/screen.tsx`                | 10         | 13          |
| `features/appearance-behavior/section.tsx`         | 10         | 12          |
| `features/models/catalog-panel.tsx`                | 10         | 11          |
| `features/voice/screen.tsx`                        | 8          | 11          |
| `features/composer/advanced/composer.tsx`          | 7          | 7           |
| `features/group-setup/screen.tsx`                  | 6          | 10          |
| `features/themes/theme-creator.tsx`                | 6          | 8           |
| `features/group-chat/screen.tsx`                   | 6          | 7           |
| `features/data/screen.tsx`                         | 5          | 8           |
| `features/themes/theme-editor.tsx`                 | 5          | 7           |
| `composition/chat/web-research-settings-panel.tsx` | 5          | 6           |

## A. Controls that do nothing, or appear to

Confirmed by tapping unless marked "code only".

1. **Personas: the pencil on any persona below the first screen.** The screenshot before and after the tap is pixel-identical. The editor does open, but at the top of the page, and the page does not scroll to it (`features/personas/screen.tsx:247`, `openEditor`; the only `scrollTo` is for errors, line 129). The same inline pattern probably affects the eye (Preview) button; that was not run.
2. **Settings: "Edit" beside "Run AI on this device".** Nothing visible changes. The handler only sets the message "On-device engine is GGUF." (`features/connections/screen.tsx:720-725`), which is drawn at the very bottom of Settings, three screens down, under the version line. There is nothing to edit behind this button.
3. **App Lock: the "Require PIN when returning" switch** (code only). Its handler is `() => undefined` and it is enabled while no lock exists (`features/app-lock/section.tsx:77-83`), so turning it on does nothing. The PIN fields below are what actually set the lock.
4. **Group setup: the per-person "Tools" switch.** Already recorded in `STATUS.md`: labelled "not used yet", the driver never reads it.

## B. Tappable, but drawn as plain text

Seen on screen. Each is a button to the accessibility tree and body text to the eye.

- **Personas:** "Set active", "Add to group", "Use in current chat", "Delete" on every card. "Delete" has no danger colour and sits beside "Use in current chat". The wand and "+" at the top are bare icons with no container.
- **Settings:** "Test servers", "+ Add Server", and the "Edit" in finding A2.
- **Image generation:** "Generated images" and "Browse on-device SD models" look like a heading with a description under it. "Test" and "Find on network" are bare text.
- **Voice settings:** "How I speak" and "Voice packs" look like a label with a value under it.
- **Chat Settings:** "Model Parameters" is a button drawn as a line of text above the heading.
- **Thread title card:** "Preview" and "Rename".
- **Group setup:** every name under "Add people" is bare blue text; so is "Info".
- **Models:** "Use Apple Intelligence", "Import GGUF file", "Import MLX folder", "Hugging Face", "Unload model (free memory)".
- **Memory:** "Refresh". **Files:** "Reload".
- **Chat list:** the folder, "…" and gear icons have no container (they are 44pt targets, and conventional, so this is the mildest case).

## C. States that cannot be told apart

- **Message tools:** "Search" (enabled, tappable) is drawn as the same square outlined box as "Think" and "Code" (disabled). "Writing options", "Attach" and "Dictate" on the same sheet are filled chips. Three styles for one kind of control.
- **Disabled with no reason given.** There are 384 `disabled=` props in the screens. Seen without any explanation: "Use in current chat" on the Default Prompt card, "Compact" under the transcript, "Start" in Group setup (the reason is a separate line further down), the three Export buttons while "Working…" shows. "Think" and "Code" in Message tools are the good example: they say why in the control itself.
- **Not exposed as buttons to VoiceOver:** the six thread menu items, the "Recent" and "Archived" filters, and "Set active" on persona cards are generic elements, so VoiceOver does not announce them as actionable.
- **Page title:** Chat Settings opens under a bar that says "Settings".

## D. Failures that show nothing

From reading the code. None of these was triggered on a device.

- **Sync on/off:** if the change is rejected, the handler returns and the switch stays where the person put it (`features/sync/screen.tsx:76-84`).
- **Delete message:** if deleting fails, the confirmation dialog stays open with no message (`features/transcript/core/transcript.tsx:1092-1097`).
- **Source links in replies:** if the link cannot be opened, nothing happens (`transcript.tsx:465`, `:509`).
- **Chat Settings:** the write queue discards a failed save (`features/chat-settings/screen.tsx:298`). At least one caller reports its own error (line 410); the others were not checked one by one.
- **Wider pattern:** about 80 places in the screens catch an error and continue (`catch {`, `.catch(() => undefined)`), 23 of them in `composition/chat/screen.tsx`. Many are legitimate cleanup. They have not been sorted into "fine" and "hides a failure from the person".

Feedback that does work, for contrast: Copy shows "Markdown copied." or the failure; the support links say what to do when the website cannot open; edit-message saves and the bubble updates.

## E. Where messages go

Several screens write their result into a line of text at the bottom of a long page (Settings is the confirmed case, A2). A message the person cannot see is the same as no message.

## Recommended order of repair

1. **Give `NativeButton` a visible default.** One change in `native-button.tsx`: default `mode` to `outlined`. That gives a border to 273 buttons at once. Then mark the one main action per screen `contained`, and give destructive actions the error colour. The 27 explicit `mode="text"` uses need a look each: a few are deliberate (inline links).
2. **Make revealed editors visible.** Personas first: scroll the editor into view when it opens, or move it into a dialog like the edit-message one. Then check Preview, the connection editor, Memory edit and the Library rename for the same pattern.
3. **Remove or repair the dead controls** in A2, A3 and A4.
4. **One place for messages.** A snackbar or a banner pinned in view, used by every screen, instead of text at the end of the page.
5. **Say why a control is disabled,** in or directly under the control.
6. **Row buttons** in B that are not `NativeButton` (Image generation, Voice settings, Chat Settings) should use the Settings row pattern already in the app: link colour plus a chevron.
7. **Sort the swallowed errors** in D, starting with the four named ones.
8. **Walk the screens not covered above,** on the phone and in dark mode.

## Repair, same day

The owner then asked for the repair: every tappable element looks tappable in every colour scheme, every tap is answered on success and on failure, and controls that are truly broken say `TODO` and what is needed.

| Finding                         | What was done                                                                                                                                                                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root cause, B                   | `NativeButton` can no longer be drawn as bare text. Paper's `Button`, `IconButton` and `List.Item` are replaced by visible versions, and `Pressable` by `Tappable`, which draws an edge when there is none. Edge colour reaches 3:1 in every built-in theme (tested).     |
| A1 persona pencil               | Fixed: the editor scrolls into view and a notice names the persona being edited.                                                                                                                                                                                          |
| A2 Settings "Edit"              | Marked: tapping shows a `TODO` naming the missing on-device engine page.                                                                                                                                                                                                  |
| A3 App Lock switch              | Marked: tapping shows a `TODO` and points to the PIN fields.                                                                                                                                                                                                              |
| A4 group "Tools" switch         | Marked: tapping shows a `TODO`.                                                                                                                                                                                                                                           |
| C look-alike states             | Disabled `Tappable`s are fainter with a dashed edge, and say why when tapped.                                                                                                                                                                                             |
| C disabled with no reason       | Every disabled button now answers a tap; nine have their own reason, the rest name the control.                                                                                                                                                                           |
| C not announced as buttons      | `Tappable` gives a button role unless another is set.                                                                                                                                                                                                                     |
| D named silent failures         | All four now report in view, plus layout change, support vote and open, and tool-server header save.                                                                                                                                                                      |
| D wider pattern                 | Unhandled promise rejections are reported in view. The remaining catches are background loads and cleanup.                                                                                                                                                                |
| E messages at the end of a page | One notice pinned at the top of the screen; 79 status and error lines feed it.                                                                                                                                                                                            |

Found while repairing, not in the audit above:

- **Settings "App Lock" row opened nothing.** Fixed: it opens the page that holds App Lock.
- **Settings "Pair" (Remote Access) does nothing:** no pairing panel is ever passed to Settings. Marked `TODO`.
- **Message "Branch"** only makes an in-memory copy shown as dots. Marked `TODO`.
- **Arena "Full suite"** is permanently blocked. Marked `TODO`.
- **Saving an integrated MCP server failed on the phone** with "Cannot read property 'randomUUID' of undefined". Fixed.
- **"Test servers", Files "Reload", Memory "Refresh", "Clean temporary files"** gave no sign of having run. They now state the result.
- **Terms, Changelog, Rate** rows: their messages now start with `TODO` and say what is needed.

Still open: page title "Settings" over Chat Settings; the notice cannot draw above the native dropdown picker; disabled switches; the screens listed under "Not walked" have not been looked at since the change; nothing has been seen on the phone.
