# Linux setup: CueMix 5 + OpenDeck (Stream Deck Mk.2)

## How it works

```text
Stream Deck key ──► OpenDeck "Run Command" ──► bin/cuemix up line3-4
                                                   │  HTTP + WebSocket (CDP, 127.0.0.1:9222)
                                                   ▼
                              CueMix 5 renderer: gApp.appdata.datastore.setV("kiMixFader", 340, gain)
                                                   │  CueMix's own WebSocket (169.254.229.124:1280)
                                                   ▼
                                             UltraLite-mk5
```

On Windows the old `motu_control.js` bridge was loaded into CueMix's main process. The stock
`app.asar` (CueMix 5 1.0.0) never loads that file, so on Linux we instead start CueMix with
Chromium's DevTools port and evaluate the same `setV()` call from outside. CueMix's files are
not modified, the on-screen faders move along with the keys, and an upgrade of CueMix only
breaks things if MOTU renames the datastore keys.

## 1. Start CueMix with the debugging port

Quit CueMix, then:

```bash
~/Projects/cuemix5-control/scripts/launch-cuemix.sh
```

To make that the normal way CueMix starts, change the `Exec=` line in
`~/.local/share/applications/cuemix.desktop` to:

```ini
Exec=/home/YOU/cuemix5-control/scripts/launch-cuemix.sh
```

The port listens on 127.0.0.1 only. Any program running as your user can use it to control
the CueMix window (that is the point), so don't forward or expose it.

## 2. Put `cuemix` on the PATH

```bash
ln -s ~/Projects/cuemix5-control/bin/cuemix ~/.local/bin/cuemix
```

OpenDeck's PATH already includes `~/.local/bin`. Check it:

```bash
cuemix get line3-4
```

## 3. Stream Deck keys: OpenDeck plugin (recommended)

The **CueMix 5** plugin adds four actions: **Volume Up**, **Volume Down**, **Mute** and
**Mix Select**. Each
key shows the target's current level, and lights its MUTE button red while that target is
muted, including changes made in CueMix itself (polled 4×/s over one connection). Hold a
volume key to keep stepping.

### Selected mix (Phones / Main)

Channel targets (`main1-2` … `phones1-2`) and the `master` target act on the **selected mix**:
Phones by default. **Tap** a **Mix Select** key to switch between Phones and Main, so the same
keys then set what goes to the studio monitors, and the `master` keys become the Main output's
master level and mute. **Hold** it for ½ s to mute or unmute the selected mix's master; the key's
top plate turns into a lit red MUTED while that master is muted. (A tap acts on release, so the
plugin can tell it apart from a hold.) Channel keys show the selected mix under their label, and their fader ticks
take its color (red = Phones, white = Main). `phones-master` and `main-master` always control
their own mix.

The selection is stored in `~/.config/cuemix5-control/state.json` and shared with the CLI:

```bash
cuemix mix              # show
cuemix mix main         # or: phones, toggle
```

```bash
scripts/install-plugin.sh     # builds dist/ and copies it into ~/.config/opendeck/plugins/
```

Restart OpenDeck (quit it from the tray and start it again). The actions appear under
**CueMix 5** in the action list. Drag one onto a key, then choose a **Target** and, for volume
keys, an optional **Step (dB)** in its settings panel. Re-run the install script and restart
OpenDeck after changing the plugin, `src/`, `art/keys.js` or `cuemix.config.json`.

Keys read **OFFLINE** while CueMix isn't running, was started without the launcher, or hasn't
connected to the interface yet. They recover on their own within ~2 s once it is.

Developer check, without OpenDeck (uses Line 9-10 in the Headphones mix and restores it):

```bash
OPENDECK_PLUGINS=/tmp/odtest scripts/install-plugin.sh
node test/mock-opendeck.js /tmp/odtest/io.github.konf1ikt.cuemix5.sdPlugin
```

## 3b. Stream Deck keys: Run Command (no feedback)

In OpenDeck, drag **Starter Pack → Run Command** onto a key and fill **Key down** with one
of the following. Leave Key up empty.

Targets are named after the computer-side USB playback devices, not what you route through
them, so the keys stay valid when you reassign apps.

| Target | What it controls | Up / Down / Mute |
|---|---|---|
| `main1-2` | USB Main 1-2 playback, in the selected mix | `cuemix up main1-2` / `cuemix down main1-2` / `cuemix mute main1-2` |
| `line3-4` | USB Line 3-4 playback | `cuemix up line3-4` / `cuemix down line3-4` / `cuemix mute line3-4` |
| `line5-6` | USB Line 5-6 playback | `cuemix up line5-6` / `cuemix down line5-6` / `cuemix mute line5-6` |
| `line7-8` | USB Line 7-8 playback | `cuemix up line7-8` / `cuemix down line7-8` / `cuemix mute line7-8` |
| `line9-10` | USB Line 9-10 playback (loopback) | `cuemix up line9-10` / `cuemix down line9-10` / `cuemix mute line9-10` |
| `phones1-2` | USB Phones playback | `cuemix up phones1-2` / `cuemix down phones1-2` / `cuemix mute phones1-2` |
| `phones-master` | Headphones mix master | `cuemix up phones-master` / `cuemix down phones-master` / `cuemix mute phones-master` |
| `main-master` | Main 1-2 mix master | `cuemix up main-master` / `cuemix down main-master` / `cuemix mute main-master` |

`mute` toggles. Use `mute <target> on` or `mute <target> off` to force a state. The USB channel
targets adjust that channel inside the selected mix (`cuemix mix`, Phones by default). Add `--mix main` to adjust
the same channel in the Main 1-2 mix instead.

Other forms:

```text
cuemix up line5-6 4            # 4 dB instead of the configured step
cuemix set line7-8 -20         # absolute level in dB, or "off"
cuemix up line5-6 --mix main   # adjust USB 5-6 in the Main 1-2 mix instead of Phones
cuemix down input:usb5-6 --mix line3-4
cuemix list
```

## 4. Config

`cuemix.config.json` in the repo (or `~/.config/cuemix5-control/config.json`, which wins):

| Key | Meaning |
|---|---|
| `port` | DevTools port; must match `CUEMIX_PORT` in the launcher (9222). |
| `defaultMix` | Selected mix when none has been chosen yet. `phones` = the Headphones mix. |
| `stepDb` | dB per key press (default 2). |
| `maxDb` | Ceiling for up presses and `set` (default +6 dB; CueMix itself allows +12). |
| `switchMixes` | Mixes the Mix Select key cycles through (default `["phones", "main"]`). |
| `targets` | Names for keys: `{ "input": "usb3-4" }` (a channel's send into `defaultMix`, or into `"mix"` if given), `{ "bus": "phones" }` (that mix's master fader), or `{ "index": 340 }` (raw `kiMixFader` index). |

Levels step in dB rather than raw gain. The original bridge added 0.05 to the linear gain, which
barely moves loud channels and jumps at quiet ones. Below −60 dB a down press goes to −inf; an up
press from −inf comes back in at −60 dB.

## Topology reference

`kiMixFader` / `kiMixMute` index = `bus * 32 + input` (from `dev.js`, which documents the
layout as 32 inputs × 14 output buses). `koBusFader` / `koBusMute` index = bus.

| Bus | Mix | | Input | Channel |
|---:|---|---|---|---:|
| 0 | Main 1-2 | | Mic 1 / Guitar | 0 / 1 |
| 2 | Line 3-4 | | Line 3-8 | 2-7 |
| 4 | Line 5-6 | | S/PDIF | 8-9 |
| 6 | Line 7-8 | | ADAT 1-8 | 10-17 |
| 8 | Line 9-10 | | USB 1-2 (Main) | 18 |
| 10 | Phones | | USB 3-4 / 5-6 / 7-8 / 9-10 | 20 / 22 / 24 / 26 |
| 12 | Reverb | | USB Phones / Reverb return | 28 / 30 |

`test/targets.test.js` checks this against the hand-recorded indices in `MATRIX-NOTES.md`.

## Troubleshooting

- **"Cannot reach CueMix's debugging port"**: CueMix isn't running, or was started without
  the launcher (from the plain desktop entry, for example).
- **"CueMix is not connected to the interface"**: CueMix is open but on its device list /
  login screen.
- **Key does nothing in OpenDeck but works in a terminal**: turn on **Show output** in the
  Run Command settings to see the error.

## Key art

`art/png/` has a 144×144 image for every target (`<target>-up`, `-down`, `-mute`, and `-mute-off`
as a spare unmuted look), drawn in CueMix's style. The label outline and fader-cap ring use the
color CueMix gives that output pair, and the mute key copies CueMix's MUTE button. In OpenDeck,
select the key, click its image, and pick the PNG. To change colors, labels or sizes, edit
`art/generate.js` and run `node art/generate.js` (needs `rsvg-convert` for the PNGs).
`art/preview.png` shows a sample.

Also in `art/png/`: `nav-prev`, `nav-next` and `nav-home` for OpenDeck's page/profile
navigation keys, and `mix-phones` / `mix-main` (the plugin's Mix Select key draws itself).
