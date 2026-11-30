/// Credential APIs backed by the native OS secure store.
pub mod secrets;

#[path = "../runtimes"]
pub mod runtimes {
    #[path = "gguf/mod.rs"]
    pub mod gguf;

    #[path = "mlx/mod.rs"]
    pub mod mlx;
}

#[path = "../remote"]
pub mod remote {
    #[path = "crypto/mod.rs"]
    pub mod crypto;

    #[path = "routes/mod.rs"]
    pub mod routes;

    #[path = "media/mod.rs"]
    pub mod media;
}

/// T101 (RE-11): authenticated iPhone-to-Mac USB route (framing,
/// handshake over pairing proofs, mode/device state).
#[path = "../usb"]
pub mod usb {
    #[path = "frames/mod.rs"]
    pub mod frames;

    #[path = "session/mod.rs"]
    pub mod session;

    #[path = "guard/mod.rs"]
    pub mod guard;
}

/// Companion feature surfaces (menu-bar / tray behavior layer).
#[path = "../features"]
pub mod features {
    #[path = "sync-setup/mod.rs"]
    pub mod sync_setup;

    #[path = "sharing/mod.rs"]
    pub mod sharing;
}

/// T102 (RE-07, RE-10, UI-15): startup, window-close/quit, sleep/wake
/// and protocol-version compatibility decisions.
#[path = "../lifecycle"]
pub mod lifecycle {
    #[path = "mod.rs"]
    pub mod service;
}

/// T103 (ER-07): composition gate wiring remote/USB session admission,
/// sealed chat serving and the sync opt-in decision into one host path.
#[path = "../composition"]
pub mod composition {
    #[path = "remote/mod.rs"]
    pub mod remote;
}

/// T116 (AU-04, AU-05): desktop CLI equivalent of the typed
/// deep-link automation family (`locallab://shortcut/...`).
#[path = "../automation/mod.rs"]
pub mod automation;

#[cfg(target_os = "macos")]
#[path = "../platform/storage/mod.rs"]
pub mod storage;
