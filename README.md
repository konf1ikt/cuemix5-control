# cuemix5-control

Control MOTU **CueMix 5** from a Stream Deck on Linux: volume up/down and mute for the
**UltraLite-mk5**'s mixer channels, with keys that show live levels and mute state.

![Live keys](art/preview-live.png)

It comes as two things:

- **An OpenDeck plugin** (Volume Up, Volume Down, Mute, Mix Select). Keys show the current dB
  and light red while muted, including changes made in CueMix itself. Hold a volume key to keep
  stepping, and tap or hold Mix Select to switch between the Headphones and Main mixes or mute the
  selected mix's master.
- **A `cuemix` command** (`cuemix up line3-4`, `cuemix mute main-master`, `cuemix mix main`) for
  scripts, hotkeys, or any Stream Deck app that can run a command.

> Unofficial. Not affiliated with or supported by MOTU. Tested with CueMix 5 1.0.0 and an
> UltraLite-mk5 on Linux with OpenDeck 2.14. Other MOTU Gen 5 interfaces (e.g. 828) use different
> channel layouts and are not supported yet.

## How it works

CueMix 5 is an Electron app. `scripts/launch-cuemix.sh` starts it with Chromium's DevTools port
on `127.0.0.1:9222`, and this project calls the same internal `setV()` function CueMix's own
faders use. CueMix's files are never modified, the on-screen faders move with your keys, and
CueMix keeps handling the connection to the interface.

```text
Stream Deck ─► OpenDeck plugin / cuemix CLI ─► CueMix 5 (DevTools, localhost) ─► UltraLite-mk5
```

## Requirements

- Linux with CueMix 5 for Linux installed and connected to an UltraLite-mk5
- Node.js 22 or newer (no npm packages needed)
- `rsvg-convert` (librsvg; usually already installed) for the plugin's key images
- [OpenDeck](https://github.com/nekename/OpenDeck) for the Stream Deck plugin

## Install from the OpenDeck plugin store

*(Not listed yet.)* Once it is: install **CueMix 5** from OpenDeck's Plugins tab, then make sure
CueMix is always started with its DevTools port, e.g. by adding the flag to your CueMix desktop
entry's `Exec=` line:

```ini
Exec=/path/to/com.motu.cuemix5 --remote-debugging-port=9222
```

Keys read OFFLINE until CueMix is running that way. You also need Node.js 22+ and `rsvg-convert`.

## Install from source

```bash
git clone https://github.com/konf1ikt/cuemix5-control.git ~/cuemix5-control
cd ~/cuemix5-control
```

1. **Start CueMix through the launcher.** Quit CueMix, then run it with the path to your CueMix
   binary:

   ```bash
   CUEMIX_APP=/path/to/com.motu.cuemix5 scripts/launch-cuemix.sh
   ```

   To make this permanent, point your CueMix desktop entry's `Exec=` at the launcher and set
   `CUEMIX_APP` there, or edit the default path at the top of `scripts/launch-cuemix.sh`.

2. **Check the CLI works:**

   ```bash
   ln -s ~/cuemix5-control/bin/cuemix ~/.local/bin/cuemix
   cuemix list
   cuemix get line3-4
   ```

3. **Install the OpenDeck plugin**, then restart OpenDeck:

   ```bash
   scripts/install-plugin.sh
   ```

   The actions appear under **CueMix 5**. Drag one onto a key and pick a **Target** in its
   settings.

## Targets

Targets are named after the computer's USB playback devices, not after what you route through
them.

| Target | Controls |
|---|---|
| `main1-2`, `line3-4`, `line5-6`, `line7-8`, `line9-10`, `phones1-2` | That USB playback pair in the **selected mix** |
| `master` | Master level/mute of the **selected mix** |
| `phones-master`, `main-master` | Master of the Headphones / Main 1-2 mix, always |
| `mic` | Mic 1 input in the selected mix |

The selected mix is Headphones by default. Switch it with a **Mix Select** key or with
`cuemix mix main` / `cuemix mix phones`. The plugin and the CLI share the setting.

## CLI

```text
cuemix up <target> [dB]       cuemix set <target> <dB|off>    cuemix mix [phones|main|toggle]
cuemix down <target> [dB]     cuemix mute <target> [on|off]   cuemix list
cuemix get <target>           --mix <mix>   (one-off override)
```

Steps are in dB (default 2 dB). The ceiling is +6 dB, and below −60 dB a step down goes to −inf.

## Configuration

Copy `cuemix.config.json` to `~/.config/cuemix5-control/config.json` to change the step size,
ceiling, which mixes Mix Select cycles through, or the target list. Re-run
`scripts/install-plugin.sh` and restart OpenDeck afterwards. All options and the full channel
index table are in [docs/LINUX-SETUP.md](docs/LINUX-SETUP.md).

## Key art

`art/png/` has 144×144 images in CueMix's style for every target (up / down / mute), page and
home navigation keys, and the mix selector, for apps that use static images. Regenerate them
with `node art/generate.js`.

![Static keys](art/preview.png)

## Security note

The DevTools port only listens on `127.0.0.1`, but any program running as your user can use it
to control the CueMix window. Don't forward or expose port 9222.

## Development

```bash
npm test                                                      # index-math unit tests (offline)
OPENDECK_PLUGINS=/tmp/odtest scripts/install-plugin.sh
node test/mock-opendeck.js /tmp/odtest/io.github.konf1ikt.cuemix5.sdPlugin   # live plugin test
```

The live test needs CueMix running through the launcher. It uses Line 9-10 in the Headphones
mix, briefly mutes and unmutes the Headphones master, and restores everything afterwards.

`scripts/package-plugin.sh` builds the release file
(`dist/io.github.konf1ikt.cuemix5.streamDeckPlugin`). Publishing steps are in
[docs/CATALOG-SUBMISSION.md](docs/CATALOG-SUBMISSION.md).

Layout: `src/cuemix.js` (CueMix control library), `bin/cuemix` (CLI), `art/keys.js` (key
drawings), `opendeck/` (plugin source), `scripts/` (launcher, plugin build/install/package).
[docs/HISTORY.md](docs/HISTORY.md) and [docs/TECHNICAL-REFERENCE.md](docs/TECHNICAL-REFERENCE.md)
cover how the mixer layout was worked out.

## License

MIT. See [LICENSE](LICENSE). CueMix and UltraLite are trademarks of MOTU, Inc.
