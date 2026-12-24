# Paid readiness review (2026-12-24)

Question: what stands between today's `main` and charging people money?

**Answer: nothing in the app can take money today, and no paid product has been decided.** The first step is a decision about what is being sold, not code.

Method: a read-only review of code and records at `c8534da` (`main`). Nothing was run: no tests, builds or network calls. Paths are relative to the repo root. The progress record is [STATUS.md](../STATUS.md).

## Where things stand

### What is being sold: undecided, and the records conflict

- **Free:** `submission/readiness/2026-11-13/STATUS.md:5,14` records "free in all eligible countries", all 175 territories.
- **No store:** `plans/lm-mini-screenshot-gap/12-priority.md:9,90,128` and `impl/README.md:55` forbid any price, subscription, restore flow or Pro catalogue, and say App Lock "should not sit behind a purchase".
- **Optional Pro:** `plans/07-sources-and-decisions.md:34` says "Free local path complete. Optional production Pro…"; `plans/01-architecture.md:18` names RevenueCat.
- **A Pro matrix exists only as a package:** `packages/entitlements/src/index.ts:10-17` lists appLock, cloudBackup, groupChat, arena features and remotePairing; local chat and LAN sync are never gated (`:19-20`).
- **No product ids or prices anywhere.** `modules/billing/src/index.ts:4-6,11-19` says they come from release config.
- **The listing sells nothing hosted.** It describes on-device chat, your own server, or your own API key (`submission/en-US/description.txt:3-5`).

### Purchase path: none

- No StoreKit, RevenueCat or in-app purchase dependency in `apps/mobile/package.json`.
- `NativePurchasePort` is an interface with no implementation (`apps/mobile/features/billing/client.ts:31-35`).
- The root layout mounts `<BillingProvider>` with no `baseUrl`, client or native adapter (`apps/mobile/app/_layout.tsx:122`), so the client is null (`features/billing/provider.tsx:46-56`).
- Settings shows "Local-only mode: core features are free without any store." (`features/billing/section.tsx:9-17`).
- `docs/app-store-submission.md:32` says the same. The card that would build it, T112, is open (`plans/status/README.md:94`).

### Entitlement enforcement: nothing is gated

- `createEntitlements` is not called from any app; only its own tests and one API test use it.
- App Lock is the only consumer of an entitlement port, and with none supplied it is free (`modules/app-lock/src/index.ts:189-190`, `apps/mobile/app/_layout.tsx:104-113`).
- Remote Access hard-codes `paywall: false` (`apps/mobile/features/connections/remote-knobs.ts:18,45`).
- The one server-side gate is on backup routes (`services/api/features/backup/index.ts:71,99,113`), which are not registered in the server.
- Design gaps for when billing is built:
  - `recordPurchase` does not check whether a transaction id is already held by another user (`modules/billing/src/index.ts:149-160`).
  - The purchase route passes a client-supplied receipt to a verifier that does not exist (`services/api/features/billing/index.ts:57-66`).
  - The local entitlement record is a plain store flag with a 30-day offline grace (`packages/entitlements/src/index.ts:27,106-113`).

### Servers: not deployed

- **`services/api`:** the entry point registers only `GET /health` (`services/api/src/index.ts:1-27`). The auth, billing, backup, support, catalogue, metrics and lock-recovery routes are registered only in tests. Every store is in memory. `schema/001_services.sql` is referenced by no code. There is no rate limiting, session expiry or mail transport (`features/auth/index.ts:33-37,71-74`); pending email tokens have no expiry (`:39-44`).
- **`services/relay`:** a real opaque WebSocket forwarder with a Dockerfile and compose file. No hosting config, domain or TLS in the repo. Read at the trust boundary (not an audit; the cryptography in `packages/remote/crypto` was not examined):
  - Anyone can register a route: a companion needs only a 16+ character credential of its own choosing, with no account or entitlement (`src/index.ts:362-402`).
  - Limits are global: 64 connections and 1,024 routes, no per-IP limit (`:40-51,350-354`). 64 sockets from one client deny everyone.
  - Credentials and tickets travel in the URL query string (`:363-364,408`), where proxies log them.
  - `/metrics` and `/healthz` are unauthenticated (`:174-190`).
  - State is in memory, so a restart drops every route.
  - Audit lines carry routing metadata only, never payloads (`:53-57`, `cli.ts:20-23`).
- **What the store build points at:** no first-party server. The relay URL comes from the desktop's QR code (`packages/service-contracts/src/pairing.ts:15`); no default relay host exists.
- **Remote Access is not wired on the phone.** `RemotePanel` (`apps/mobile/features/remote/screen.tsx:35`) is imported nowhere, and nothing passes `pairingPanel`, so "Pair" reveals nothing (`features/connections/screen.tsx`). T096 and T103 are open.
- **The desktop side is not shippable.** The macOS installer job is blocked on T164 sidecars and Windows is unsigned (`.github/workflows/desktop-release.yml:31,64`).

### Accounts and data

- No accounts in the build: `<AccountProvider>` has no `baseUrl` (`apps/mobile/app/_layout.tsx:121`), so Settings says "Local-only mode: no account is required".
- If accounts were switched on as written: sign-in and anonymous only, no sign-up or password reset (`features/account/section.tsx:62-80`); deletion is labelled "Delete account (support metadata)" and does not remove backups or purchases (`services/api/features/support/index.ts:402-414`); unverified emails can sign in (`features/auth/index.ts:346-357`).
- Data leaving the device today goes to user-chosen endpoints and download hosts. The published privacy label has six categories including a linked User ID (`submission/readiness/2026-11-13/apple-privacy-published.json`).

### Store and legal, as recorded

- **Exists:** a privacy policy draft that says it "must be reconciled with the final release" (`site/public/privacy/index.html`); a support page and email; listing text, age rating (18+) and content rights saved in App Store Connect; 18 screenshots from build 34.
- **Missing:** the site is not live, so the in-app privacy and support links are dead; no terms (the Settings row says "Terms are not published as a separate page yet.", `features/connections/settings-root.ts`); no subscription disclosure, refund or billing-issue copy; reviewer notes are provisional; the encryption answer is to be reassessed while `app.json:22` asserts no non-exempt encryption.
- **For the owner to confirm with Apple (not legal advice):** digital features unlocked in the app must use in-app purchase; a restore mechanism is required; subscriptions need price, period, terms and privacy links on the purchase screen; apps that allow account creation need in-app deletion; a paid app needs the Paid Apps agreement, banking and tax.

### Operations

- No crash or error reporting; diagnostics are a local, off-by-default trace log.
- Support is email only; the in-app board is inert (`features/support/section.tsx:16-26`).
- Nothing exists for server monitoring, alerting or backups.
- Relay cost exposure would be the owner's, with open registration and no per-user accounting.

### Quality gate

- All 12 rows of the acceptance sheet are "Pending" (`submission/APPLE-HANDOFF.md:41-54`).
- The only physical-device proof is build 32: one on-device generation and Stop. Build 34 records `finalInferencePassed: false`.
- 0.1.1 builds 39 and 40 have no evidence of reaching Apple.
- Open device defects: a native SIGABRT on one catalogue model; persona parroting in group chat.
- Unproven on a phone: cloud providers other than OpenRouter (never called with a real key); API key persistence in the iOS keychain (unit-tested only); both UI refinement passes.
- 18 UI specs still drive the removed connection form and cannot pass.

## Ranked list

### A. Must be true before any money is taken

| #   | Item                                                                                                                                                     | Type                         | Size              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------- |
| A1  | Decide the product: what is paid, the model (paid app, one-time unlock, subscription) and the price. Reverses the recorded "free" and "no store" lines. | Decision                     | Hours             |
| A2  | Apple commercial setup: Paid Apps agreement, banking, tax.                                                                                               | Owner                        | Days (Apple-side) |
| A3  | Read back App Store Connect for 0.1.1, cut a build from `main`, run the 12-row sheet on a physical iPhone (owner items 16–17).                           | Owner, plus code for defects | Days              |
| A4  | Publish `site/public/` and DNS; reconcile the privacy policy; settle terms and fix the Terms row.                                                        | Owner, about an hour of code | 1–2 days          |
| A5  | Fix or remove the catalogue model that hits the native SIGABRT; hide or finish Remote Access "Pair".                                                     | Code                         | Days              |
| A6  | Only if anything is unlocked in-app: native purchase, restore, transaction verification, a paywall with disclosures, products in App Store Connect.      | Code and owner               | 1–2 weeks         |
| A7  | Only if a hosted service is sold: see path 3.                                                                                                            | Code, owner, decision        | Weeks to months   |

### B. Should be true before a public paid launch

- Retake screenshots; finalise reviewer notes and the encryption answer (owner item 18).
- Crash visibility: a reporting SDK (changes the privacy label) or a commitment to Xcode Organizer and TestFlight crash data.
- Real-key checks of each offered cloud provider, and keychain persistence across restart.
- Refund and billing-issue wording on the support page.
- iPad pass (`supportsTablet` is true).
- Repair or delete the 18 stale UI specs.

### C. Can follow

Parroting in group chat; image resampling; per-seat models; widgets and Live Activity; desktop installers; CloudKit and USB sync; hosted accounts, backup and the support board; reconciling the task ledger.

## Paths to a first paid user

| Path                                                       | Adds                                                                                                                                                                                                              | Rough elapsed time |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 1. Paid app, no accounts, no servers                       | A price, then A2–A5. Almost no new code. Sells what the listing already describes.                                                                                                                                | 1–2 weeks          |
| 2. Free app with a one-time Pro unlock, checked on-device  | A6, and a choice of what is locked (nothing is today).                                                                                                                                                            | 2–3 weeks          |
| 3. Subscription for a hosted service (the relay)           | Phone pairing wired up; a signed desktop companion; the relay deployed behind TLS with per-user admission, per-IP limits and monitoring; a trust-boundary audit; server-side entitlement checks; everything in A6. | 1–3 months         |

**The two decisions that change the path most:**

1. Is the paid thing the app itself or a hosted service? No hosted service exists today.
2. If there is an unlock, is it verified on the device or by a server? Server verification brings accounts, in-app deletion, persistence and operations with it.

## Could not determine from the repo

- The state of Apple agreements, banking and tax.
- Which 0.1.1 build exists at Apple.
- Whether the site resolves today (not checked).
- Whether any relay or API is running anywhere; the repo shows no evidence of one.
- The soundness of the relay's cryptography.
- The intended price.
