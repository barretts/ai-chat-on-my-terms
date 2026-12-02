# Cut 5 — Look, pictures, and per-chat appearance

State: **partial**. Not implemented. Low-battery sync deferral is pending because no sync port is mounted on the reply path. Not a ledger card. Do not mint a task ID.

Source: [12-priority.md](../12-priority.md) Cut 5, and the appearance, theme, and pictures half of [05-overrides-and-appearance.md](../05-overrides-and-appearance.md). Chat-settings inheritance stays in Cut 4.

Depends on: Cut 2’s crop and expression grid, so “face at the top” and sprites have something to show. Generate-missing-expressions stays off until Cut 6. Do not start Cut 6 in the same step.

Deferred proof: T159H for themes, low-battery UI, and icons.

Owned paths: `apps/mobile/features/themes/theme-editor.tsx`, `apps/mobile/features/appearance-behavior/section.tsx`, and a per-chat customize sheet reached from the thread overflow. Those theme and appearance paths exist.

## One appearance scroll

- **Behavior:** Settings **Appearance** is one scroll: look and feel, theme, low battery, glass, wallpaper and dim, pictures, follow-replies, new-chat suggestions, legacy-versus-shine composer, and enter key. Themes and the creator are one tap in.
- **Surfaces:** appearance-behavior section and theme editor.
- **Already exists:** File 05 says bubble styles, glass, a low-battery profile, and full-width replies exist, and that wallpaper dim, icon slots, the picture section, suggestion pills, the composer switch, and the enter-key control on this screen do not. The composer already treats return as newline or send in code. Unverified.
- **Check:** An appearance test renders the scroll in that order. Add it beside `apps/mobile/features/appearance-behavior/` or `apps/mobile/features/themes/`. There is no dedicated package script; do not claim `pnpm test:chat-settings` covers this.
- **Out of scope:** Community browse. File 05 says leave a later note, not a dead **Browse** button.
- **Open question:** none.

## Low battery and glass

- **Behavior:** Low battery off is the default in the capture’s sense of a switch the person turns on. When on, it does all three things in its subtitle: no glass, plain streaming text, and deferred sync until the message finishes, while the screen stays awake for that reply. Glass is its own switch when low battery is off.
- **Surfaces:** appearance-behavior. `apps/mobile/features/appearance-behavior/battery-rn.ts` exists.
- **Already exists:** File 05 says a low-battery profile and glass exist, and that the three-part promise is the gap. Unverified which of the three already run.
- **Check:** An appearance test with the flag on asserts headers are not frosted, the streaming fixture is plain text, and a wake lock is held until the reply fixture finishes. Sync deferral is asserted against the sync port if one is mounted; if it is not, label that part pending rather than passing it.
- **Out of scope:** A new sync system.
- **Open question:** none.

## Default, Messenger, and the creator

- **Behavior:** Ship **Default** (“Clean deep purple Material 3 theme”) and **Messenger**. **Create** has Colors, Style, and Preview, then Save. Seed `#673AB7` in light mode shows auto colors, Rounded bubbles, and the sample conversation before Save. Saved themes appear under My Themes and can be selected. Style includes the bubble styles, the font list file 05 names, profile images, avatar size, and the icon slots. Replacing the Send icon changes the composer send glyph and nothing else.
- **Surfaces:** `apps/mobile/features/themes/theme-editor.tsx`. `messenger-desktop.tsx` exists; whether it is the Messenger theme is unverified.
- **Already exists:** File 05 says the theme editor has bubble styles. The creator’s seed, preview, and icon slots are the gap. Unverified.
- **Check:** A theme test creates from that seed, finds the theme in My Themes, and asserts only the send glyph changes when that slot is replaced.
- **Out of scope:** Community cards, download counts, and **Get**.
- **Open question:** none. The font list is truncated on screen at Sora; file 05 also names Manrope. Ship the names file 05 lists, and do not add further families.

## Per-chat customize

- **Behavior:** **Customize Chat** covers background, dim, both avatars, font, and the four bubble colors, scoped to this conversation. **Using global** restores the shared wallpaper. A custom wallpaper at 15% dim appears in this chat and not the next.
- **Surfaces:** a sheet from the thread overflow. Thread reads the saved override.
- **Already exists:** File 05 says there is no per-chat appearance sheet and no wallpaper dim. Unverified.
- **Check:** A thread test applies a fixture wallpaper and dim, opens a second chat, and sees the shared wallpaper there.
- **Out of scope:** Changing sampler values. Those are Cut 4.
- **Open question:** none.

## Pictures

- **Behavior:** The pictures block matches file 05: hide pictures, face at the top, picture above messages, picture size, You, AI, character expressions (Both, Large sprite, Message avatar, Off), sprite size and position, outfit changes, show the character its own look, create-missing-expressions, full-width replies, text size, and button size. Face at the top uses the Cut 2 crop. Large sprite shows mood art to the right at medium size. Off shows neither. Full-width keeps the person’s messages in a bubble and lets assistant text use the row. Outfit changes default to **Ask first**, and the menu also offers **Always** and **Never** as file 05’s honest values, named as such rather than as captured selections. Create-missing-expressions defaults off.
- **Surfaces:** appearance section and the thread.
- **Already exists:** File 05 says the picture, sprite, and outfit section is absent, and full-width replies exist. Unverified.
- **Check:** A thread test toggles face, sprite, and full-width and asserts the layout. Ask first raises a confirmation before a picture change. Create-missing-expressions off does not call an image server.
- **Out of scope:** Turning create-missing-expressions into a working generator. Cut 6 enables that, and it stays optional.
- **Open question:** Expression names below the fold stay unlabeled, as in Cut 2. This cut does not name them.

## Enter key and the other behavior rows

- **Behavior:** **Follow new replies**, **New chat suggestions**, **Legacy message input**, and **Enter key** Auto | Send | New line sit on this scroll. Auto sends from a hardware keyboard and inserts a newline on the phone. The phone edit dialog from Cut 1 stays a newline. Suggestions are scrolling prompt pills on an empty chat, off unless the person turns them on.
- **Surfaces:** appearance section and composer. `apps/mobile/features/composer/core/composer.tsx` exists.
- **Already exists:** File 05 says the composer already treats return as newline or send in code, and that this screen has no Auto/Send/New line control. Suggestion pills are absent. Unverified.
- **Check:** `pnpm test:composer` for Auto, Send, and New line. An appearance test shows pills only when the suggestion flag is on, using neutral starter phrases, not capture text.
- **Out of scope:** Adult roleplay as suggestion copy.
- **Open question:** none.
