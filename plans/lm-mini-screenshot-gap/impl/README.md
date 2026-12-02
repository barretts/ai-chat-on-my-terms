# Implementation plans for the screenshot gap

These files say how to build the behaviors in [01](../01-home.md) through [11](../11-data-tools-platform.md), in the order [12-priority.md](../12-priority.md) already chose. They are writing plans. They are not task cards, they have no feature IDs, and they do not add rows to [the execution ledger](../../README.md) or to [plans/status](../../status/README.md).

The surface files remain the description of what the screenshots show. An implementer reads the surface file for copy and layout, and the cut file here for what to change, what to leave, and what check would prove it. Do not start the next cut in the same step.

## State

Every plan below is **queued**. Nothing in this folder is implemented. Cut 1 has not been coded.

No plan mints a `T` number. When a build is requested, the worker still follows [03-execution.md](../../03-execution.md): one behavior, a small functional smoke check, fixture evidence labeled as fixture, and device proof left for the named T159 shard. A smoke pass does not mark a feature verified.

## Files

| Plan | Builds | Does not build |
| --- | --- | --- |
| [cut-01-home-and-thread.md](cut-01-home-and-thread.md) | Home list and an honest thread, from files 01 and 04 | Branch, compact, the call loop, later cuts |
| [cut-02-persona-stage-and-group.md](cut-02-persona-stage-and-group.md) | Persona stage and the group room, from files 02 and 10 | Generated expressions, Arena |
| [cut-03-voice-and-call.md](cut-03-voice-and-call.md) | Voice settings and the call, from file 08 and the call screen in file 04 | The rest of the thread work already in cut 1 |
| [cut-04-inheritance-context-branch.md](cut-04-inheritance-context-branch.md) | Per-knob chat overrides, parameters, compact, and branch | Appearance, which is cut 5 |
| [cut-05-appearance.md](cut-05-appearance.md) | Global look, theme creator, per-chat pictures | Community theme browse |
| [cut-06-servers-models-images.md](cut-06-servers-models-images.md) | Settings root, servers, catalog, image generation | The tools page, which is cut 7 |
| [cut-07-data-and-tools.md](cut-07-data-and-tools.md) | About you, memories, lock, storage, import/export, tools, on-device analytics | Backup, the public feature board, iOS edges |
| [cut-08-ios-edges-and-arena.md](cut-08-ios-edges-and-arena.md) | Widgets, Watch switches, Shortcuts, Live Activity, Arena | A watch client designed from the two switches |
| [surface-03-prompts.md](surface-03-prompts.md) | The prompt library in file 03 | A new cut number. File 12 does not schedule this surface |

## Open questions

They stay open. A plan names one only when it blocks a behavior. It does not answer it.

| Question in file 12 | Blocks |
| --- | --- |
| Sixteen expression names below the fold | Cut 2 labels past the twelve names in file 02 |
| Tail of the “face and pose” template | Cut 6, that one template’s missing words |
| Overflow menus on the lock rail and on a saved prompt | Cut 2 lock-rail menus; file 03’s saved-prompt menu |
| Add-server sheet below Unsloth | Any server kind that is not one of the six local rows or a cloud kind this product already has |
| Recognition languages below German | Inventing the rest of the captured list. Cut 3 uses the system recognizer’s list instead |
| Full suite prompts and duration | Cut 8 Full suite content |
| Whether “reply at the same time” streams every seat | Nothing, until a real room disagrees. File 10 already chooses the seats that should answer |
| Idle TTL choices besides “LM Studio default (60 min)” | Cut 6 menu options beyond that one row |

## Leave alone while implementing

Do not edit, revert, or stage these unless the user explicitly releases them:

- `apps/mobile/composition/chat/group-chat-route.tsx`
- `apps/mobile/composition/chat/group-driver.ts`
- `apps/mobile/composition/chat/group-driver.test.mts`
- `lm-mini-screenshots/`

Group-room wording can land on `apps/mobile/features/group-setup/screen.tsx` and in `packages/groups/turns`. Behavior that only exists inside the three composition files stays unbuilt until those files are released.

## What no cut builds

A price, a subscription, a FREE badge, a Pro catalog, an account wall, a public feature-request board, `lmmini://`, the reference product name in system strings, or the adult roleplay from the capture as sample copy.
