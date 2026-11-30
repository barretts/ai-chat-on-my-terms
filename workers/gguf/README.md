# Local GGUF worker

This crate supervises the separate `llama-server` process and owns its control channel. The worker uses local executable and model files. The desktop build stages llama.cpp tag `v0.4.1` at commit `b29c606`, with Metal enabled for Apple Silicon. For standalone use, set `LOCALLAB_LLAMA_SERVER` to the local executable. Build options and SHA-256 digests are in the [desktop sidecar build record](../../apps/desktop/src-tauri/binaries/BUILD-RECORD.md). The pin is published in the [upstream release](https://github.com/ggml-org/llama.cpp/releases/tag/v0.4.1).

Build and test the supervisor:

```sh
cargo test --manifest-path workers/gguf/Cargo.toml --offline
cargo build --release --manifest-path workers/gguf/Cargo.toml --target aarch64-apple-darwin
```

The worker reads one tab-delimited command per line from stdin and emits tab-delimited replies/events on stdout. Commands are `health`, `status`, `load<TAB>absolute-model-path<TAB>cpu|apple-gpu`, `cancel`, `stop`, and `shutdown`. Paths in status escape `%`, tab, CR, and LF as `%25`, `%09`, `%0D`, `%0A`. Sidecar stdout/stderr are isolated from the protocol. CPU uses zero GPU layers; Apple GPU requests 99 layers and requires a Metal-enabled sidecar. The sidecar binds only to loopback. `cancel`/`stop` kills and reaps the child; worker drop also cleans it up. Crashes become `sidecar_crashed` errors on the next status/load operation.

The Apple Silicon build verified arm64 binaries, system-only linkage, Metal device discovery, and the worker protocol on macOS.
