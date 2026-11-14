# Submission preparation — November 13, 2026

Goal: complete all release preparation, including screenshots and a supported Mac route, without submitting the app for review or publishing it.

Owner decisions: free in all eligible App Store countries. Defer the website until the other preparation is complete. Preserve the permanent app identity and existing user data. Final review submission and public release remain excluded.

## Completion requirements

| Requirement | Current evidence / remaining action |
| --- | --- |
| Release scope and functional candidate | Build 32 has one TestFlight installation. Source audit found missing explicit external-service consent; implementing a native destination-specific gate. A replacement signed candidate is required after code changes. |
| Data-flow inventory and App Privacy | Live questionnaire not configured. Inventory real shipping integrations, distinguish on-device processing from optional remote processing, and prepare accurate declarations. |
| Age rating and content rights | Live questionnaire and content-rights field not configured. Complete from actual capabilities and model/artwork licenses. |
| Price and availability | Owner approved free in all eligible countries. Configuring price and eligible territories in the Apple draft. |
| Current-source native screenshots | Existing 18 uploaded screenshots and provenance retained. Recapture/reconcile with the replacement candidate and verify Apple assets and order. |
| Native iPhone and iPad qualification | Verify real model execution, history, cancellation/lifecycle, imports/exports, permissions, sharing consent/decline and readable layouts. Paired iPhone was locked; owner has now unlocked it. Preserve existing phone data. |
| Mac qualification | Assess the iPad-on-Apple-Silicon compatibility route using the actual native candidate. Do not equate the separate Tauri app or simulator rendering with App Store Mac acceptance. |
| Reviewer route and selected build | Draft has no selected build. Replace provisional notes with exact reproducible review steps, then attach the accepted candidate. |
| Public policy/support site | DNS unresolved for aichat.sosuke.com. Owner explicitly deferred this work until the remaining preparation is done. Reconcile and publish the existing static pages afterward. |
| Final Apple validation | Verify required fields/assets and draft state without clicking Submit for Review. Preserve manual release. Resolve or explicitly record remaining provider/account gates. |
| Delivery and evidence | Keep generated projects, credentials, archives and device data out of Git. Commit/push task changes and verify the remote revision. |

This checklist is an active work record, not a completion claim. The October receipts remain historical evidence for build 32 and its original screenshots.
