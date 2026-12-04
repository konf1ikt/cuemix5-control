# Project history: recovering the Windows-era controller

A recovered starting point for external control of CueMix 5, with the MOTU UltraLite-mk5 as the target interface.

This page describes the material the project was rebuilt from: the old Windows-era HTTP bridge
(`src/motu-control.js`), the matrix notes, and a packet capture. None of it is needed to use the
current tools; see the [README](../README.md) and [LINUX-SETUP.md](LINUX-SETUP.md) for that.

## Project contents

```text
cuemix5-control/
├── README.md
├── src/
│   └── motu-control.js
├── docs/
│   ├── TECHNICAL-REFERENCE.md
│   ├── MATRIX-NOTES.md
│   └── TEST-PLAN.md
└── (reference/mk5-websocket-capture.txt: kept locally, not in the public repo)
```

- `src/motu-control.js` is the recovered `motu-control(2).js` from the archive. Its contents are preserved; only the filename has been normalized.
- `docs/MATRIX-NOTES.md` is a copy of the supplied Obsidian note. It is preserved as supplied, including the incomplete `setV()` example.
- `reference/mk5-websocket-capture.txt` (no longer in the repo; it contained a device serial number) was the original tcpdump text capture from the archive. It is raw evidence, not a decoded WebSocket protocol specification.
- `docs/TECHNICAL-REFERENCE.md` organizes what these artifacts establish and separates that from older investigation leads.
- `docs/TEST-PLAN.md` lists a cautious order for validating the recovered behavior on the current setup.

## Important: this is not a standalone app

`src/motu-control.js` exports a function that expects an Electron `BrowserWindow`-like object named `mainWindow`. It then calls `mainWindow.webContents.executeJavaScript()` to run code inside CueMix's renderer, where the `gApp.appdata.datastore` object is expected to exist.

The file does not launch CueMix, create a window, or implement the CueMix-to-hardware WebSocket connection. It is the small HTTP command bridge that was loaded by some surrounding Electron/main-process code. That surrounding loader is not present in the recovered file.

## Recovered HTTP commands

When the module is loaded and its exported function is called with `mainWindow`, it starts an HTTP server on port `9000`:

```text
GET /cmd/up/<channel-index>
GET /cmd/down/<channel-index>
GET /cmd/mute/<channel-index>
```

For example, assuming the bridge is running and channel index `128` is the desired target:

```text
http://127.0.0.1:9000/cmd/up/128
http://127.0.0.1:9000/cmd/down/128
http://127.0.0.1:9000/cmd/mute/128
```

These examples describe the recovered route format; they have not been tested against the current installation.

## Safety note

Do not expose the recovered bridge to a shared or untrusted network. The original code does not explicitly bind its server to the loopback interface, authenticate callers, or validate channel indices against a known allowlist. The routes also change mixer state using HTTP GET requests. Treat it as a historical prototype until those issues are addressed.

## Validation

The recovered JavaScript passes a Node.js syntax check. That only verifies JavaScript syntax; it does not verify that CueMix still exposes the same renderer globals or that the commands work with the current CueMix version.

See [TEST-PLAN.md](TEST-PLAN.md) before attempting live tests.

## Version control and preserving the upstream app

This project is intended to live in its own Git repository, separate from the installed CueMix application directory. Do not make the CueMix installation or a full `app.asar` extraction the repository. See [GIT-WORKFLOW.md](GIT-WORKFLOW.md) for the recommended layout, comparison commands, safe ASAR inspection, and remote-backup workflow.
