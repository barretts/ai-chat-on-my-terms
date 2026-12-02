# Handoff

The screenshot-cut sequence has been implemented and is uncommitted. Do not commit unless the user asks. Read the current item before editing.

## Current item

Cuts 1–8 and the prompt library are implemented and uncommitted. Mobile `tsc --noEmit` exited 0 after the tool-settings type fix. The three group-composition files are still the pre-existing 28 insertions and 5 deletions. `lm-mini-screenshots/` was not edited. Nothing was committed. T128 and T159 were not run.

Recorded gaps, left on purpose or because the owning path was out of the slice:

- The preserved group driver does not run mention-only turns, simultaneous replies, or save-memory unloading.
- Image resize notes the shrink but does not resample the bytes.
- Low-battery sync deferral has no sync port.
- A queued image job does not paint a sprite back into the expression grid.
- Several Cut 6 connection and image form values are session-only.
- The live Search pill can still follow web-research mode instead of the tools-page switch.
- Analytics samples are not written from the send path, so the chart stays empty until a reply records timing.
- Full suite Arena content stays blocked. PC voice falls back to the phone. Large v3 Turbo has no on-device file. There is no ActivityKit bridge and no watch client.

Next work is one of those gaps, or a commit, only if the user asks.

## Completed

Writing task (the `lm-mini-screenshot-gap` plan set): finished and uncommitted. Do not commit unless the user asks. Nothing is staged. Branch `main` matches `origin/main`. HEAD is `3a9a062` (`Merge upstream main and publish pending release evidence`). That commit is the base. It is not a commit of this writing work.

## Plan set

`plans/lm-mini-screenshot-gap/` still holds the original 14 surface files, plus `pro-pages.md`:

- `00-screenshot-index.md`
- `01-home.md`
- `02-persona-stage.md`
- `03-prompts.md`
- `04-chat-thread.md`
- `05-overrides-and-appearance.md`
- `06-settings-servers-models.md`
- `07-parameters.md`
- `08-voice.md`
- `09-images.md`
- `10-groups-and-arena.md`
- `11-data-tools-platform.md`
- `12-priority.md`
- `README.md`
- `pro-pages.md` — the reference pages where Pro is required. A description, not a build queue.

`plans/lm-mini-screenshot-gap/impl/` holds the implementation plans. They are not a second execution ledger and they have no task IDs:

- `README.md` — index, open questions, and the leave-alone list
- `cut-01-home-and-thread.md`
- `cut-02-persona-stage-and-group.md`
- `cut-03-voice-and-call.md`
- `cut-04-inheritance-context-branch.md`
- `cut-05-appearance.md`
- `cut-06-servers-models-images.md`
- `cut-07-data-and-tools.md`
- `cut-08-ios-edges-and-arena.md`
- `surface-03-prompts.md` — file 03, which `12-priority.md` does not assign to a cut

`plans/README.md` points at the surface set. The added lines are:

> The screenshot-derived gap plan for LM Mini 1.10.13 is in [lm-mini-screenshot-gap](lm-mini-screenshot-gap/README.md). It is a writing plan, not a second execution ledger.

## Next item

Only after a separate build request: code for Cut 1, using `plans/lm-mini-screenshot-gap/impl/cut-01-home-and-thread.md` and Cut 1 in `plans/lm-mini-screenshot-gap/12-priority.md`.

**Cut 1 — Home and the thread tell the truth.** It is files 01 and 04, minus branching and compact if they need the parameter work first; those two follow in cut 4. Cut 1 still includes the home list (Chats / Groups, the empty group state, the Chat and Group fabs, the persona strip, Search and Select) and a thread that shows its header, connection failure, model name, message actions, attach and transcribe, and export. Do not start Cut 2 in the same step. Open questions stay in that file under "Open questions the screenshots do not answer." Do not invent them.

## Leave alone

The user said these three files were already modified before this writing work. Git shows them modified and unstaged. Git does not prove authorship timing. Do not stage, revert, or edit them:

- `apps/mobile/composition/chat/group-chat-route.tsx`
- `apps/mobile/composition/chat/group-driver.ts`
- `apps/mobile/composition/chat/group-driver.test.mts`

`git diff --stat` for those three: `group-chat-route.tsx` 1 line, `group-driver.test.mts` 12 lines, `group-driver.ts` 20 lines (3 files, 28 insertions, 5 deletions).

## Other dirty or untracked paths

Keep these. Do not treat them as the group-chat edits, and do not revert them as stray work.

- `plans/README.md` — modified. The pointer above. Part of the writing task.
- `plans/lm-mini-screenshot-gap/` — untracked. The 14 surface files, `pro-pages.md`, plus `impl/` (10 plan files). Part of the writing task. The gap README points at `impl/` and at `pro-pages.md`.
- `handoff.md` — untracked. This checkpoint.
- `lm-mini-screenshots/` — untracked. 135 PNG files, `IMG_0191.PNG` through `IMG_0325.PNG`, and no other file types. Reference captures for the plan. Do not commit them unless the user asks. Do not edit or delete them as part of a build.

No other modified or untracked paths. No staged changes.

## Checks actually run

- `git status` (full) and `git status --porcelain=v1 -uall`
- `git diff --stat` and `git diff --cached --stat` (cached diff empty)
- `git diff -- plans/README.md`
- `git diff --stat` on the three group-chat files
- `ls -la plans/lm-mini-screenshot-gap/`
- `git rev-parse HEAD` and `git log -1 --format='%h %s'`
- `find lm-mini-screenshots -type f` (135 files, 0 non-PNG)
- Read of the `plans/README.md` pointer, Cut 1 in `plans/lm-mini-screenshot-gap/12-priority.md`, and the previous `handoff.md`

No app tests. No commit. This pass confirmed the plan files exist and are uncommitted. It did not re-review the plans against the screenshots.

Later writing pass, implementation plans only:

- `git status` and `git diff --cached --stat` (nothing staged)
- Read of `handoff.md`, the gap README, `12-priority.md`, `plans/03-execution.md`, `plans/status/TEMPLATE.md`, and the experience and success sections of files 01–11
- `ls` of `plans/lm-mini-screenshot-gap/`
- Existence checks for the feature paths the plans name (history, personas, group setup, chat settings, themes, appearance, voice, speech, memory, app lock, widgets, tool settings, connections, models, composer, `packages/groups/turns`, `packages/arena/engine`). Behavior inside those files was not re-read. The new plans say so.

No app tests. No commit. No application source edits.

Later writing pass, Pro pages only:

- Read of `handoff.md`, the gap README, the screenshot index, and the Pro mentions in surface files 02 and 04–12 and the impl cuts
- Image reads of the Pro shots the plan relies on, listed in `pro-pages.md`
- A text search of the 135 PNGs for Pro, FREE, Get Pro, Unlock, Upgrade, and the price lines, used only to find candidates
- `pro-pages.md` written; a pointer added in the gap README; this current-item update

No app tests. No commit. No application source edits. The three group-chat files and `lm-mini-screenshots/` were not edited. Open questions in `12-priority.md` were not answered.

## Known gaps

The user asserted the three group-chat files were already modified before this writing work. Git shows them modified. Git does not prove they predate the writing task, or who changed them.
