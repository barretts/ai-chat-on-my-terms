# Build 34 native screenshot package

These are current-source native Release captures for version 0.1.0 (34), prepared November 13–14, 2026. They do not represent the older production build 23 or the historical October build-32 package.

The six-screen sequence is conversation, model catalog, connection choices, saved conversations, response controls, and dark conversation. Each of the three dedicated simulators imported the same three fictional conversations through Import & export → Import LM Studio export and the native document picker. No database or application state was seeded.

- `en-US/iphone/`: six 1320 × 2868 PNGs, iPhone 18 Pro Max, iOS 27.0.
- `en-US/ipad/`: six 2064 × 2752 PNGs, iPad Pro 13-inch (M5), iOS 27.0.
- `en-US/duo-outer/`: six 1398 × 2034 PNGs, iPhone Duo outer display, iOS 27.1.
- `contact-sheet-*.jpg`: review aids; never uploaded as screenshots.
- `evidence/`: additional native keyboard and layout evidence. The Duo XCTest rotation requests did not change its outer display orientation; `verification.json` records that limitation explicitly.
- `fixtures/sample-conversations.json`: the fictional import fixture.

Apple's current [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) explicitly accept all three dimensions, including Duo. All 18 images decoded, were unique and opaque RGB, and were inspected at full resolution and in contact sheets. Native scrolling continues beyond some viewports. The captured connection status shows no model selected; imported fictional responses do not establish live inference.

`manifest.json` verifies 996 shipping source inputs against the build workspace, records source revision plus diff checksum, native executable and embedded-JavaScript hashes, fixture identity, devices/runtimes, and per-image frame and PNG hashes. The EAS input IPA hash is retained as an input identity; Xcode may re-export or re-sign the uploaded package.

`apple-asset-library-upload.json` maps all images to Apple asset IDs. `apple-upload-receipt.json` records all 18 saved and ordered placements in the existing English (U.S.) draft. The owner approved replacing the older placements; the old assets remain in Asset Library. No App Review submission or public release was performed.

The reusable capture tools live in `../0.1.0/tooling/`. `refresh-set.py` and `verify-layout.py` accept this package as their final output-root argument. Use `manifest-current.py` for this source-aware manifest; the historical `build-manifest.py` belongs to the older package.
