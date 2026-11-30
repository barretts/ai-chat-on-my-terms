# Submission preparation — November 13–14, 2026

Goal: complete release preparation, including current screenshots and a qualified Mac route, without submitting for App Review or releasing publicly.

Owner decisions: free in all eligible countries; defer the website until other preparation is complete; preserve app identity and user data. The owner reserved the final privacy Publish action and has now performed it. The agent verified the published six-category label.

| Requirement | Current evidence / remaining action |
| --- | --- |
| Release candidate | Source commits d36b49c and da6b63e add destination-specific sharing consent, an Apache-2.0 mobile model catalog, and dependency notices. Signed build 0.1.0 (34) uploaded successfully. |
| TestFlight | Apple reports VALID, IN_BETA_TESTING, APP_STORE_ELIGIBLE. Build 34 is assigned to internal Owner, with one tester. See apple-testflight-build34.json. |
| Selected store build | Build 34 attached to the existing 0.1.0 draft. Fresh readback remains PREPARE_FOR_SUBMISSION. See apple-selected-build34.json. |
| App Privacy | Published by the owner, verified in the portal and API: Photos or Videos, Audio Data, Other User Content, Browsing History, Search History, and User ID; App Functionality, linked, no tracking. See apple-privacy-published.json and image. |
| Age and content rights | Approved age declarations saved with an 18+ override. Content-rights declaration saved Yes. |
| Price and availability | Free, all 175 Apple territories, available on app release. Future territories automatic. |
| Current-source screenshots | Fresh dedicated iPhone, iPad and Duo simulators run the embedded-JavaScript Release candidate. Fictional chats imported through normal document pickers. All 18 native PNGs passed decoding, unique/opaque validation, full-resolution visual review and current Apple dimension specifications. All 18 Apple placements were replaced, ordered and verified under ../../screenshots/0.1.0-build-34/. Historical October assets retained. |
| Native iPhone acceptance | Actual 0.8B local inference and cancellation verified on installed build 32. Physical device still reported 32 after owner said 34 was updated; clarification pending. This is not final build-34 acceptance. No disconnected-network proof yet. |
| Native iPad and sharing consent | Simulator UI and transport checks in progress. Record native fixture transport separately from actual model inference. |
| Mac route | Official TestFlight Mac app installed; installed product is build 34 and launches. Owner reported closure after Enter. The log records an uncaught UIKit focus exception during diagnostic state capture on macOS 26.7.1. Owner chose Mac unavailable for this release; Mac App Store availability is now saved off. No Mac release qualification is claimed. |
| Reviewer notes | Replace provisional notes with the exact tested local-model route after candidate QA. |
| Public policy/support site | aichat.sosuke.com DNS unresolved; owner deferred deployment until remaining preparation is done. |
| Final validation and delivery | Finish current screenshot uploads, QA and notes; verify all required metadata without submission; commit/push changes and verify remote SHA. |

No App Review submission or public release has been performed. The October receipts remain historical evidence for build 32. Generated projects, credentials, archives, IPAs, and device data stay outside Git.
