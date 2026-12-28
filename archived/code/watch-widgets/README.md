# Apple Watch and widget settings (archived 2026-12-27)

The Widget Settings and Apple Watch screens, their stores, the routes `/widgets` and `/watch`, and the widget snapshot contract. None of it was reachable: both rows were already hidden in Settings because there is no native widget bridge and no watch client, and the snapshot publisher did nothing without a bridge. Left the workspace at commit `d3c1aa4`.

The tables these stores used (`watch_settings`, `widget_prompts`) stay in the migration chain, so data on existing installs is untouched.

The Live Activity preference stays in the app (`apps/mobile/features/live-activity/preference.ts`): the send path reads it to decide whether a reply keeps going after the app leaves the screen. It no longer calls the snapshot publisher, which never drew anything.

- `mobile-features-watch` was `apps/mobile/features/watch`
- `mobile-features-widgets-ios` was `apps/mobile/features/widgets-ios`
- `mobile-app` holds `apps/mobile/app/watch.tsx` and `apps/mobile/app/widgets.tsx`
- `modules-widgets` was `modules/widgets`
