# Replacement release candidate

The November preparation requires a replacement for build 32 because a source audit found that remote requests lacked explicit destination-specific sharing consent.

## Product changes

- Ask before sending content to a remote AI/service endpoint. Identify the actual origin and explain messages/history/instructions/memories, attachments, images/audio and tool results. Remember permission only for the current app session, scoped separately to each origin and to web research. A saved API key or Persona model binding does not grant permission.
- Declining blocks the transport; cancellation remains effective while the prompt is open. The main chat preflight asks before creating a remote turn, including default provider destinations. Expose reset of sharing permissions in Settings. Accommodate safe areas, keyboard dismissal and window resizing in the new dialog.
- Use the three pinned Apache-2.0 Qwen3.5 GGUF recommendations (0.8B, 2B, 4B) for the mobile store catalog. The broader development catalog contained explicit adult recommendations and undeclared/restricted licenses that were not appropriate to attest as store recommendations. Publisher/license links are available in model details. Existing installed blobs and user-configured connections are not deleted.
- Bundle dependency notices from the installed production dependency graph and expose searchable open-source notices in Settings.
- Record the assessed OS-encryption exemption in the source configuration. The cryptographic implementation is unchanged from the build-32 assessment; verify the signed replacement artifact before relying on this declaration for release.

## Verification before native build

- Mobile/shared UI typecheck: passed.
- Composition and catalog regression suite: 42 files, 321 tests passed, including six consent boundary tests. Tests requiring local servers were run with loopback access; the restricted first attempt could not bind its test servers.
- Store configuration and scene lifecycle regression suite: six tests passed.
- Pinned Hugging Face model cards for all three recommendations were fetched and explicitly declare `license: apache-2.0`. Artifact digests/revisions remain those in the catalog; actual model download and inference are separate runtime checks.

## Runtime work in progress

- Paired physical iPhone is available and unlocked. A dedicated signed XCTest driver launches the installed build 32 and opens a new verification chat without clearing history.
- The 0.8B model is downloading through the normal native model flow. No fake provider or seeded model is used for this physical inference check.
- Xcode advertises both Mac Catalyst and Designed for iPad/iPhone destinations. Opening the raw store IPA payload directly failed with an executable-format error; this is not evidence of successful Mac compatibility. A supported Mac build/install/test route remains required.

No App Review submission or public release is authorized by this record. Age/privacy declaration edits await the owner's specific approval following an automatic approval-review rejection; unrelated preparation continues.

## Final transport review

Build 33 completed successfully as an intermediate candidate. A final audit identified MCP discovery/tool calls that still used the global transport. Route those through the consent-aware fetcher and obtain permission before the bounded discovery timeout starts. Existing downloaded models outside the new recommendation set also retain explicit use/removal controls. Sharing cancellation text refers to the declined service request rather than incorrectly claiming that an earlier AI request was never sent, and HTTP destinations disclose lack of transport encryption.

The final composition/catalog/MCP suite passes 43 files / 327 tests; mobile typechecking passes. Build 33 is not the final release candidate and has not been uploaded. The next signed build includes these final source changes.

Physical baseline: the normal native download installed the 532.5 MB Qwen3.5 0.8B artifact, and the local model completed streaming. For the synthetic arithmetic prompt, the actual assistant response was “The result is 4.” A prior exact-string instruction was not followed by the small model; its response was still generated locally and must not be represented as an exact-match pass. Network-disconnected proof and verification on the replacement build remain separate checks.

Owner approved the specific age-rating declarations and the five-category linked-for-app-functionality, non-tracking App Privacy disclosure. The age questionnaire is saved with an 18+ override. Content-rights attestation awaits its separate owner approval.
