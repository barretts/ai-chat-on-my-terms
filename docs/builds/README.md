# Build records

One file per build that produced an artifact or an Apple readback. A record is written from the artifact or the readback, never from intent. The current release state is in [STATUS.md](../../STATUS.md).

| Build | Record | Notes |
| --- | --- | --- |
| 21 | [ios-preview-21.md](ios-preview-21.md) | Internal preview |
| 22, 23 | [ios-production-22.md](ios-production-22.md), [ios-production-23.md](ios-production-23.md) | Store-signed |
| 24–28 | [ios-preview-24.md](ios-preview-24.md) … [ios-preview-28.md](ios-preview-28.md) | Internal previews for T179 device proof |
| 29 | none | Pinned in `eeb0b59`; its cloud build status was never recorded |
| 30, 31 | none | Numbers used up by failed local-tool setup; explained in the build 32 record |
| 32 | [ios-production-32.md](ios-production-32.md) | Uploaded, `IN_BETA_TESTING`; with its encryption assessment and TestFlight receipt |
| 33 | none | Pinned in `7236fb3`; never dispatched (build quota) |
| 34 | [ios-production-34.md](ios-production-34.md) | Uploaded, `IN_BETA_TESTING`, selected for the 0.1.0 draft; written afterwards from the readiness records |
| 35–38 | none | Not in Git at all; probably used up by local `autoIncrement` builds |
| 39 | none | `1cd32f1` says "for TestFlight 0.1.1 (39)"; no evidence of an upload |
| 40 | none | Pinned in `120359d`, which says a production build finished and an earlier 233 MB upload failed; no evidence it reached Apple |

A record for 0.1.1 (40), or whichever build becomes the candidate, is to be written once App Store Connect has been read back.
