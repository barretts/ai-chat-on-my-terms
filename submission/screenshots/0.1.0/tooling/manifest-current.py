#!/usr/bin/env python3
"""Record an immutable source/build/capture identity without adding native products to Git."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import plistlib
import subprocess


def digest(path):
    value = hashlib.sha256()
    with Path(path).open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            value.update(chunk)
    return value.hexdigest()


parser = argparse.ArgumentParser(description=__doc__)
for argument in ("root", "source-revision", "source-snapshot", "sim-app", "store-app", "input-ipa", "devices", "build"):
    parser.add_argument(f"--{argument}", required=True)
args = parser.parse_args()
root = Path(args.root).resolve()
repo = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip())
revision = subprocess.check_output(["git", "rev-parse", f"{args.source_revision}^{{commit}}"], text=True).strip()
inputs = ["apps/mobile", "packages", "modules", "patches", "pnpm-lock.yaml", "package.json", "pnpm-workspace.yaml", "tsconfig.base.json"]
files = subprocess.check_output(["git", "ls-files", "-z", "--", *inputs]).decode().strip("\0").split("\0")
identity = hashlib.sha256()
for relative in sorted(files):
    current, snapshot = repo / relative, Path(args.source_snapshot) / relative
    assert snapshot.is_file(), f"Build snapshot is missing {relative}"
    current_hash = digest(current)
    assert current_hash == digest(snapshot), f"Working source differs from build snapshot: {relative}"
    identity.update(f"{relative}\0{current_hash}\n".encode())
diff = subprocess.check_output(["git", "diff", "--binary", revision, "--", *inputs])


def application(path):
    path = Path(path)
    with (path / "Info.plist").open("rb") as source:
        info = plistlib.load(source)
    assert info["CFBundleVersion"] == args.build, "Unexpected native build number"
    assert info["CFBundleIdentifier"] == "app.locallab.mobile", "Wrong app identity"
    return {
        "bundleIdentifier": info["CFBundleIdentifier"],
        "version": info["CFBundleShortVersionString"],
        "build": info["CFBundleVersion"],
        "deviceFamilies": info["UIDeviceFamily"],
        "sdk": info.get("DTSDKName"),
        "embeddedJavaScriptSHA256": digest(path / "main.jsbundle"),
        "executableSHA256": digest(path / info["CFBundleExecutable"]),
    }


devices = json.loads(Path(args.devices).read_text())
validation = json.loads((root / "image-validation.json").read_text())
images = []
for item in validation:
    capture = json.loads((root / item["file"]).with_suffix(".capture.json").read_text())
    assert digest(root / item["file"]) == item["sha256"] == capture["sha256"]
    images.append({
        **item,
        "capture": capture,
        "appearance": "dark" if Path(item["file"]).name.startswith("06-") else "light",
        "displayConfiguration": "outer" if item["deviceFamily"] == "duo-outer" else "portrait",
    })
manifest = {
    "createdAtUTC": datetime.now(timezone.utc).isoformat(),
    "sourceRevision": revision,
    "sourceDiffSHA256": hashlib.sha256(diff).hexdigest(),
    "sourceInputFileCount": len(files),
    "sourceChangedFiles": subprocess.check_output(["git", "diff", "--name-only", revision, "--", *inputs], text=True).splitlines(),
    "sourceInputsSHA256": identity.hexdigest(),
    "sourceSnapshotMatchesWorkingInputs": True,
    "sourceNote": "Product source is the stated revision plus the recorded source diff. The complete shipping-input identity matches the native build workspace. This capture package represents a new source revision.",
    "simulatorApplication": application(args.sim_app),
    "storeApplication": application(args.store_app),
    "easLocalInputIPA": {
        "sha256": digest(args.input_ipa),
        "note": "Input to Xcode archive upload. Xcode can re-export or re-sign the uploaded package; this is not asserted as an Apple-repacked download hash.",
    },
    "fixture": {
        "file": "fixtures/sample-conversations.json",
        "sha256": digest(root / "fixtures/sample-conversations.json"),
        "importMethod": "Normal app Import LM Studio export flow and native document picker; three fictional chats; no target database injection.",
    },
    "devices": devices,
    "images": images,
    "nativeFramePolicy": "Full simulator framebuffer, black hardware mask, entirely opaque alpha channel removed with RGB pixels unchanged. No cropping, stretching or compositing. Contact sheets are review aids only.",
    "appleSpecificationURL": "https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/",
    "layoutReports": [str(p.relative_to(root)) for p in sorted((root / "evidence").glob("*/verification.json"))],
    "appReviewSubmitted": False,
    "publicReleasePerformed": False,
}
(root / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
print(f"Recorded {len(images)} native captures and {len(files)} matching build source inputs.")
