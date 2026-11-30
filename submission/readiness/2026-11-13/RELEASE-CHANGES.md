# Release candidate 0.1.0 (34)

The replacement candidate includes source commits `d36b49c` and `da6b63e`, plus the automatic build counter 34. The screenshot manifest verifies every one of 996 shipping inputs against the actual build workspace. Marketing version, bundle ID, EAS project identity and user data formats are preserved.

## Product changes

- Ask before sharing content with a remote AI/service origin or web-research destination. Explain the data involved, saved credentials, provider policies and possible charges. HTTP origins disclose lack of transport encryption. Permission is session-only, scoped by origin and purpose, and can be reset in Settings.
- Preflight main-chat sharing before persisting a remote turn, including default and Persona-effective providers. Guard provider/media/web/Brave/MCP transports. Obtain MCP permission before its bounded discovery timeout. Declining or cancelling blocks the request and preserves the main-chat draft.
- Recommend only the three pinned Apache-2.0 Qwen3.5 GGUF models (0.8B, 2B and 4B) in the mobile store catalog. Expose publisher and license links. Existing off-catalog downloads retain explicit use/remove controls.
- Bundle 587 searchable production dependency notices. Record the previously assessed OS-backed encryption exemption in the shipping configuration; the cryptographic implementation is unchanged.

## Source and binary checks

Mobile/shared UI typecheck passed. Composition/catalog/MCP checks passed 43 files and 327 tests, including six consent boundary tests. Store configuration and scene lifecycle checks passed six tests. Changed-source formatting and diff checks passed at the source checkpoint. The first restricted test attempt could not bind loopback servers; the authorized loopback rerun passed. Do not describe that restricted attempt as a green full-suite run.

The Release simulator app has embedded JavaScript and launches without Metro. Signed production build 34 passed strict/deep signature checks, bundle/version/build/SDK/family checks, production entitlements and encryption readback. Xcode uploaded the archive successfully; Apple reports VALID, IN_BETA_TESTING and APP_STORE_ELIGIBLE. Owner is assigned. Build 34 is selected in the existing App Store draft, which remains Prepare for Submission.

## Store preparation

All 18 current-source native PNGs were captured, validated and inspected. Apple explicitly accepts the iPhone, iPad and Duo dimensions. The owner approved replacing all 18 draft placements. Fresh Media Manager readback verified six correctly ordered images in each group. Older assets remain in Asset Library.

The approved age declarations are saved with an 18+ override. Content rights is saved Yes. The owner performed the final App Privacy Publish action; portal/API readback verifies six linked-for-functionality, non-tracking types: Photos or Videos, Audio Data, Other User Content, Browsing History, Search History and User ID. Price is free across all 175 Apple territories.

Mac App Store availability is saved off at the owner's request. The official TestFlight Mac installation and build-34 launch succeeded, but the owner reported a closure after Enter on macOS 26.7.1. The captured exception occurs in UIKit's orientation diagnostic state-capture callback. Mac release qualification failed; no app-source repair or Mac inference pass is claimed.

## Runtime evidence and remaining work

The physical build-32 baseline downloaded the pinned 532.5 MB 0.8B model normally and generated “The result is 4.” Cancellation worked. A prior exact-string instruction was not followed; that is not an exact-match pass. The public publisher artifact's SHA-256 matches the catalog pin. Its physical-device copy was not extracted or hashed.

The phone's TestFlight UI now shows build 34 and Open, while CoreDevice app metadata still reported 32. Final native checks are in progress using a guarded driver that exposes no existing conversation content and creates a fresh synthetic QA chat before reporting transcript text.

Native iPhone simulator checks show that declining sends zero completion requests and retains the exact draft; Allow sends one request and renders the clearly labeled synthetic protocol stream; a same-origin follow-up reuses session consent. These are transport checks, not AI inference. Additional iPad/Duo consent, enlarged-text and display evidence is being completed.

The website remains deferred until the other preparation is done. Reviewer notes and the final handoff will be finalized after native checks. No App Review submission or public release has been performed.
