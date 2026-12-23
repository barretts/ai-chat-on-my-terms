# iOS production build 34

Written December 23, 2026 from the November 13–14 readiness records. This build was uploaded and read back at the time, but no build record was written then. Everything below comes from files already in the repository; nothing here was re-verified against Apple on December 23.

## What is recorded

- App: **AI Chat on My Terms**, version **0.1.0 (34)**. Bundle ID `app.locallab.mobile`; App Store Connect app `6824682448`.
- Source: the readiness status names commits `d36b49c` and `da6b63e` (destination-specific sharing consent, the Apache-2.0 mobile model catalog and dependency notices) as the release candidate. Git never pinned build 34 before the upload: `app.json` went from 33 to 34 in `17ffeb9` on November 29, after the November 14 readback, so the number came from EAS `autoIncrement` at build time.
- Apple readback, `2026-11-14T05:26:02Z` (`submission/readiness/2026-11-13/apple-testflight-build34.json`):
  - build ID `acb2a10f-0dd4-461a-938a-7d417cd6be9c`
  - processing `VALID`, internal state `IN_BETA_TESTING`, audience `APP_STORE_ELIGIBLE`
  - `usesNonExemptEncryption: false`
  - assigned to the internal **Owner** group, one tester
  - App Review not submitted; no public release
- Selected store build: build 34 is attached to the 0.1.0 draft, which read back as `PREPARE_FOR_SUBMISSION` (`submission/readiness/2026-11-13/apple-selected-build34.json`).
- Screenshots: the 18 uploaded store screenshots were captured from this candidate (`submission/screenshots/0.1.0-build-34/`).

## What is not recorded

- The exact source commit the IPA was built from, the toolchain versions, the IPA path, its size and its SHA-256. The build 32 record has all of these; this build has none.
- A build-specific encryption assessment. Build 32 has one (`ios-production-32-encryption-assessment.md`); the declaration for 34 rests on the readback value alone.
- Acceptance on a physical iPhone. The readiness status says the device still reported build 32 after the owner said 34 was installed, and that there was no disconnected-network proof.

## Superseded

`apps/mobile/app.json` now pins **0.1.1 (40)**. Whether any 0.1.1 build reached Apple is not recorded; see [STATUS.md](../../STATUS.md).
