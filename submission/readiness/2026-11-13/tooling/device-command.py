#!/usr/bin/env python3
"""Drive only the dedicated XCTest runner through devicectl file transfer."""
import fcntl
import json
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path

device, action, *arguments = sys.argv[1:]
lock = open(f"/tmp/locallab-native-driver-{device}.lock", "w")
fcntl.flock(lock, fcntl.LOCK_EX)
command = {"id": str(uuid.uuid4()), "action": action}
for argument in arguments:
    key, value = argument.split("=", 1)
    command[key] = value
base = ["xcrun", "devicectl", "device", "copy"]
options = ["--device", device, "--domain-type", "appDataContainer", "--domain-identifier", "com.locallab.capture.xctrunner", "--quiet", "--timeout", "15"]
with tempfile.TemporaryDirectory(prefix="locallab-native-command-") as directory:
    local = Path(directory)
    (local / "command.json").write_text(json.dumps(command))
    subprocess.run(base + ["to", "--source", str(local / "command.json"), "--destination", "Documents/command.json"] + options, check=True)
    for _ in range(50):
        response_path = local / "response.json"
        copied = subprocess.run(base + ["from", "--source", "Documents/response.json", "--destination", str(response_path)] + options, capture_output=True)
        if copied.returncode == 0:
            result = json.loads(response_path.read_text())
            if result["id"] == command["id"]:
                # The caller decides whether/how to retain an app tree; no source data injection is used.
                print(json.dumps(result))
                sys.exit(0 if result["result"] == "ok" else 1)
        time.sleep(1)
raise SystemExit("Native test driver did not answer within the command deadline")
