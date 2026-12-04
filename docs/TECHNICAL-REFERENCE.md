# CueMix 5 technical reference

## 1. Scope

This project concerns external control of CueMix 5 for a MOTU UltraLite-mk5. The recovered material supports two related but distinct control paths:

1. **CueMix renderer control:** the archived JavaScript HTTP bridge invokes CueMix's internal datastore through Electron's `webContents.executeJavaScript()`.
2. **CueMix-to-interface transport:** the archived packet capture records CueMix 5 opening a WebSocket connection to the UltraLite-mk5 over the local Ethernet link.

The recovered HTTP bridge does not itself speak WebSocket. Keep these layers separate when rebuilding the project.

## 2. Recovered control bridge

Source: `../src/motu-control.js` (recovered from the archived file `motu-control(2).js`).

The module exports a function accepting `mainWindow` and creates an HTTP server on port `9000`. Each supported command calls `mainWindow.webContents.executeJavaScript()` with JavaScript that reads or writes CueMix's renderer-side datastore.

| Route | Datastore field | Behavior |
|---|---|---|
| `/cmd/up/<index>` | `kiMixFader.v[index]` | Read current value, add `0.05`, clamp maximum to `1.0`, write via `setV()` |
| `/cmd/down/<index>` | `kiMixFader.v[index]` | Read current value, subtract `0.05`, clamp minimum to `0.0`, write via `setV()` |
| `/cmd/mute/<index>` | `kiMixMute.v[index]` | Read current value and write `0` when it is exactly `1`, otherwise write `1` |

The write calls use these datastore keys:

```js
gApp.appdata.datastore.setV("kiMixFader", channelIndex, value);
gApp.appdata.datastore.setV("kiMixMute", channelIndex, muteValue);
```

### What this code does not provide

- No bus-fader or bus-mute command.
- No absolute fader-set route.
- No state/readback endpoint.
- No WebSocket client or WebSocket message encoder.
- No authentication, channel allowlist, explicit loopback-only bind, or request-method restriction.
- No awaited result or error response from `executeJavaScript()`; the HTTP handler returns `200 OK` after dispatching the JavaScript call, not after verifying that CueMix applied the change.

The numeric channel is obtained with unary `+` from the URL path. The original code does not check that it is a finite integer or that the index exists before interpolating it into the renderer-side JavaScript.

## 3. CueMix renderer state and WebSocket context

### Evidence in the supplied Obsidian note

`MATRIX-NOTES.md` refers to these renderer-side arrays:

- `gApp.appdata.datastore.ds.kiMixFader.v`
- `gApp.appdata.datastore.ds.koBusFader.v`

It also uses `kiMixMute` and `koBusMute` for mute state. The archived command bridge independently confirms the exact `kiMixFader` and `kiMixMute` names used for its channel commands.

The note includes a before/after comparison pattern for `kiMixFader.v`:

```js
window.before = [...gApp.appdata.datastore.ds.kiMixFader.v];

gApp.appdata.datastore.ds.kiMixFader.v
  .map((v, i) => ({ i, before: window.before[i], after: v }))
  .filter(x => x.before !== x.after);
```

It also includes a bus-fader snapshot:

```js
window.busBefore = [...gApp.appdata.datastore.ds.koBusFader.v];
```

The supplied note's absolute-set example is incomplete as written:

```js
gApp.appdata.datastore.setV("kiMixFader",,0.25)
```

It has a missing second argument. A likely placeholder form is `setV("kiMixFader", INDEX, 0.25)`, but the missing index should be confirmed rather than assumed.

### Evidence in the archived packet capture

Source: a tcpdump text capture of a CueMix session (`reference/mk5-websocket-capture.txt`, kept out of the repo because it contains a device serial number).

The capture is tcpdump text output, not a packet-capture binary. It records traffic between:

- CueMix host: `169.254.230.124`
- UltraLite-mk5: `169.254.229.124`
- Interface-side TCP port: `1280`

It shows HTTP requests to `GET /` with `Connection: Upgrade` and `Upgrade: websocket`, followed by `HTTP/1.1 101 Switching Protocols` responses. It therefore provides direct evidence that the CueMix application established WebSocket sessions to the interface at that address and port in the captured session.

One handshake includes this User-Agent string:

```text
com.motu.CueMix5/1.0.0 Chrome/93.0.4577.82 Electron/14.2.9 Safari/537.36
```

The returned traffic contains readable device identifiers including `UltraLite-mk5` and `UL5XXXXXXX`. This capture confirms the WebSocket upgrade and device identity, but does not by itself decode the application-level binary messages or establish a complete message schema.

### Historical investigation leads to re-check

Earlier project discussion recorded these additional findings, but they are not established by the two source artifacts copied into this folder. Treat them as leads to verify against the current CueMix build:

- A CueMix-side local WebSocket proxy was observed at `localhost:1281`.
- The proxy was identified as `MOTUGen5WebSocketProxy`.
- A device-specific path was recorded as `/UL5XXXXXXX`.
- `kiMixFader` was associated with property ID `1016` in an earlier protocol investigation.
- `CreateDeviceMessage` was a name used in the prior message-format investigation.

Do not confuse the recorded local proxy port `1281` with the interface-side TCP port `1280` visible in the packet capture. Reconfirm both independently before writing a new client.

## 4. Channel and matrix index notes

The following mappings are copied from the supplied Obsidian note. The numbers are recorded as datastore indices. Do not silently reinterpret them as physical channel numbers.

### Line 5-6 Mix

**Inputs**

| Index | Label |
|---:|---|
| 128 | Mic 1 (AT2020) |
| 129 | Guitar In |
| 130 | Line 3 |
| 131 | Line 4 |
| 132 | Line 5 |
| 133 | Line 6 |
| 134 | Line 7 |
| 135 | Line 8 |
| 136 | SPDIF 1 |
| 137 | SPDIF 2 |
| 138 | ADAT 1 |
| 139 | ADAT 2 |
| 140 | ADAT 3 |
| 141 | ADAT 4 |

**Outputs**

| Index | Label |
|---:|---|
| 146 | Main 1-2 |
| 148 | Line 3-4 |
| 150 | Line 5-6 |
| 152 | Line 7-8 |
| 154 | Line 9-10 |

### Headphones Mix

**Inputs**

| Index | Label |
|---:|---|
| 320 | Mic In |
| 321 | Guitar in |
| 322 | Line 3 |
| 323 | Line 4 |
| 324 | Line 5 |
| 325 | Line 6 |
| 326 | Line 7 |
| 327 | Line 8 |
| 328 | SPDIF (stereo) |
| 330 | ADAT 1 |
| 331 | ADAT 2 |
| 332 | ADAT 3 |
| 333 | ADAT 4 |
| 334 | ADAT 5 |
| 335 | ADAT 6 |
| 336 | ADAT 7 |
| 337 | ADAT 8 |

**Outputs**

| Index | Label |
|---:|---|
| 338 | Main 1-2 (USB stereo) |
| 340 | Line 3-4 (USB stereo) |
| 342 | Line 5-6 (USB stereo) |
| 344 | Line 7-8 (USB stereo) |
| 346 | Line 9-10 (USB stereo, used for loopback internally) |
| 348 | Phones (USB stereo) |
| 350 | Verb (internal effect) |

### Master and Mains Mix

The note records the master controls as:

```text
koBusFader[10]
koBusMute[10]
```

The note records these Mains Mix outputs:

| Index | Label |
|---:|---|
| 18 | Main |
| 28 | Phones |
| 20 | Line 5-6 |

The exact relationship between these Mains Mix entries and the Line 5-6 / Headphones Mix index groups should be confirmed in CueMix before implementing controls for them.

## 5. Current confidence map

| Item | Status | Basis |
|---|---|---|
| Electron renderer can be targeted with `executeJavaScript()` | Confirmed in recovered bridge | `motu-control.js` |
| `kiMixFader.v` is read and written by the bridge | Confirmed in recovered bridge | `motu-control.js` |
| `kiMixMute.v` is read and written by the bridge | Confirmed in recovered bridge | `motu-control.js` |
| Fader step is `0.05`, with 0..1 clamp | Confirmed in recovered bridge | `motu-control.js` |
| CueMix connected to the mk5 using WebSocket on TCP 1280 in the captured session | Confirmed for that capture | tcpdump reference |
| Line 5-6 and Headphones Mix index mapping | Recorded, not freshly verified | Obsidian matrix note |
| Local CueMix WebSocket proxy on port 1281 and its path | Historical lead; re-test | Earlier project discussion |
| Property ID 1016 and `CreateDeviceMessage` details | Historical lead; re-test | Earlier project discussion |
| Bus control via the recovered HTTP bridge | Not implemented in recovered code | No bus routes in source |
| Current CueMix version compatibility | Not tested | Requires live environment |

## 6. Security and reliability concerns in the recovered prototype

Before using this bridge beyond a trusted local test:

1. Bind explicitly to `127.0.0.1` unless remote control is intentionally required and separately secured.
2. Validate channel indices as finite integers in a known allowlist.
3. Restrict accepted methods and consider a non-GET method for state-changing operations.
4. Await `executeJavaScript()` and return an error when the renderer rejects the operation.
5. Add a readback path so a controller can confirm the actual fader and mute state.
6. Handle CueMix closing, reloading, or losing the hardware connection.

These are recommendations for a future hardened implementation. They are not changes to the recovered source file.
