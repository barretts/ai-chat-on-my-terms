# Sidecar build record — apps/desktop/src-tauri/binaries

External binaries staged for Tauri through `bundle.externalBin` in
`tauri.conf.json`.

## Apple Silicon macOS

Built on 2026-11-21 on macOS 27.2.1 with target `aarch64-apple-darwin`,
rustc 1.90.0, CMake 4.0.2, Apple Clang 21.0.0, and macOS SDK 27.2. The
digests describe the executables before app bundle signing.

| File                                        | SHA-256                                                            |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `locallab-companion-aarch64-apple-darwin`   | `c9699b170085ef53cdeddd7c14632f8d7d9963538bbaa425017e59ae03bc1abe` |
| `locallab-gguf-worker-aarch64-apple-darwin` | `dad547258e94b11e4d2d22237a7635b8549667b55587ea6bc005fa14eea68823` |
| `llama-server-aarch64-apple-darwin`         | `de29b068d1a0943e87c4a3c938499746943222000bfc6a846290fe344cfa6a02` |

All three files are arm64 Mach-O executables that link only to macOS system
libraries. The companion returned HTTP 200 using an isolated SQLite database.
The worker responded to `health`, `status`, and `shutdown`. The companion and
worker suites passed 80 and 4 tests respectively.

llama-server uses the official [v0.4.1 release][llama-release], commit
`b29c606e28a01b1bc8c1351026a0fa6e616bf6c4`. Its CLI reports `0.4.1-dev`
at build 1 of the shallow checkout. The executable embeds Metal kernels,
detected the Apple M3 Max with `--list-devices`, and returned HTTP 200 from a
loopback router with an empty model directory and cache. Stage the upstream
MIT `LICENSE` with the app.

### Reproduce the Apple Silicon build

```sh
cargo build --locked --release --target aarch64-apple-darwin --manifest-path apps/companion/Cargo.toml
cargo build --locked --release --target aarch64-apple-darwin --manifest-path workers/gguf/Cargo.toml
git clone --depth 1 --branch v0.4.1 https://github.com/ggml-org/llama.cpp
test "$(git -C llama.cpp rev-parse HEAD)" = b29c606e28a01b1bc8c1351026a0fa6e616bf6c4
cmake -S llama.cpp -B llama-build-macos -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=11.0 \
  -DBUILD_SHARED_LIBS=OFF -DGGML_BACKEND_DL=OFF -DGGML_NATIVE=OFF \
  -DGGML_METAL=ON -DGGML_METAL_EMBED_LIBRARY=ON \
  -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_APP=OFF \
  -DLLAMA_BUILD_SERVER=ON -DLLAMA_BUILD_UI=OFF -DLLAMA_USE_PREBUILT_UI=OFF \
  -DLLAMA_OPENSSL=OFF
cmake --build llama-build-macos --target llama-server --parallel 4
```

Stage the three executables in `apps/desktop/src-tauri/binaries` with the
`-aarch64-apple-darwin` suffix and record the new SHA-256 digests.

[llama-release]: https://github.com/ggml-org/llama.cpp/releases/tag/v0.4.1

## Windows x64

Built on Windows 10.0.26200 (x86_64) on 2026-10-16. No signing applied.

### locallab-companion-x86_64-pc-windows-msvc.exe

- Source: this repo, `apps/companion` (crate `locallab-companion` 0.1.0)
- Built with: `cargo build --locked --release --manifest-path apps/companion/Cargo.toml` (rustc 1.94.0, x86_64-pc-windows-msvc)
- SHA-256: `55cc169253ee662a6b5bd7c3947f71263e4ba26992a88e463a21d5f54b82e727`

### locallab-gguf-worker-x86_64-pc-windows-msvc.exe

- Source: this repo, `workers/gguf` (crate `locallab-gguf-worker` 0.1.0)
- Built with: `cargo build --locked --release --manifest-path workers/gguf/Cargo.toml` (rustc 1.94.0, x86_64-pc-windows-msvc)
- SHA-256: `2d2232d8a2c624220e3ee10723dd87c9f75d9c4e8edcfc03c4c5fae21d220af5`

### llama-server-x86_64-pc-windows-msvc.exe

- Source: `ggml-org/llama.cpp` pinned per `workers/gguf/README.md` — tag `v0.4.1`, commit `b29c606` (checkout `b29c606e2`, "llama.cpp : bump version to 0.4.1 (#28900)")
- Built with: cmake 4.2.3 (Ninja generator), MinGW-w64 GCC 15.2.0 (WinLibs POSIX UCRT package), CPU-only:
  `cmake -B build -DCMAKE_BUILD_TYPE=Release -DGGML_CUDA=OFF -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DCMAKE_EXE_LINKER_FLAGS=-static -DGGML_OPENMP=OFF`
  then `cmake --build build --target llama-server`
- Flags notes: `-D_WIN32_WINNT=0x0A00` added to C/CXX flags (vendored cpp-httplib requires a Windows 10 macro under MinGW); `GGML_OPENMP=OFF` keeps the exe free of the `libgomp-1.dll` dynamic dependency — imported DLLs are system-only (ADVAPI32, KERNEL32, msvcrt, SHELL32, WS2_32).
- Runtime check: `llama-server --version` → `version: 0.4.1-dev (build 10964, commit b29c606e2) built with GNU 15.2.0 for Windows AMD64`
- SHA-256: `a5e417ccb40ffb78ae2ab89b3171b76313ea5e98225eb4f3c1f2aeafe1479183`
- Known gap: the optional llama-server web UI asset download failed during cmake configure (TLS verification); the binary embeds no static UI and serves only the HTTP API, which is all the gguf worker protocol needs.
- Note: built with GCC/MinGW, not MSVC — self-contained x64 Windows PE, ABI-compatible at the process boundary (the worker talks to it via loopback HTTP/CLI args only).

### Reproduce the Windows build

Sidecar exes must be rebuilt and re-hashed on every artifact change:

```
cargo build --locked --release --manifest-path apps/companion/Cargo.toml
cargo build --locked --release --manifest-path workers/gguf/Cargo.toml
git clone https://github.com/ggml-org/llama.cpp && cd llama.cpp && git checkout b29c606
cmake -B build -DCMAKE_BUILD_TYPE=Release -DGGML_CUDA=OFF -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DCMAKE_EXE_LINKER_FLAGS=-static -DGGML_OPENMP=OFF
cmake --build build --target llama-server
```

Copy with the `*-x86_64-pc-windows-msvc.exe` target-triple suffix per Tauri v2 convention.
