# Publishing and submitting to the OpenDeck plugin catalog

OpenDeck's plugin store reads the OpenAction catalog:
[`catalogue.json` in OpenActionAPI/plugins](https://github.com/OpenActionAPI/plugins).
A pull request there adds a plugin. It's checked automatically (`validate_submission.py`).

## 1. Repository setup

The public repository starts from a fresh history (no device serial, no personal email).
The original development history is kept in a separate private repository. Commits here use
GitHub's no-reply address (set per-repo with `git config user.email`).

## 2. GitHub repo settings

- Public. *(done)*
- Description (the catalog entry's `description` must match it exactly):
  `Stream Deck (OpenDeck) and CLI control for MOTU CueMix 5 / UltraLite-mk5 on Linux, with live level and mute feedback`
- Topic: `openaction` (required by the validator). *(done)*

## 3. Release

```bash
scripts/package-plugin.sh
gh release create v1.0.0 dist/io.github.konf1ikt.cuemix5.streamDeckPlugin \
  --title "v1.0.0" --notes "First release."
```

The validator requires the **latest** release to have a `.zip` or `.streamDeckPlugin` asset.
Keep `Version` in `opendeck/io.github.konf1ikt.cuemix5.sdPlugin/manifest.json` in step with the
release tag.

## 4. Catalog pull request

Fork `OpenActionAPI/plugins` and:

1. Add `icons/io.github.konf1ikt.cuemix5.png`: copy `dist/io.github.konf1ikt.cuemix5.png`
   (512×512; must be a PNG of at least 144×144).
2. Add this entry to `catalogue.json` in the **Native** section, in alphabetical order by
   repository URL:

   ```json
   "io.github.konf1ikt.cuemix5": {
     "name": "CueMix 5",
     "author": "konf1ikt",
     "repository": "https://github.com/konf1ikt/cuemix5-control",
     "description": "Stream Deck (OpenDeck) and CLI control for MOTU CueMix 5 / UltraLite-mk5 on Linux, with live level and mute feedback",
     "flags": { "ai_assisted": true }
   }
   ```

   `name` and `author` must match the manifest's `Name` and `Author`. The catalog has an
   `ai_assisted` flag for plugins written with AI help, which applies here.

3. Open the PR. The validator checks: repository URL format, the release asset, the
   `openaction` topic, the description match, the manifest's Name/Author, that action UUIDs
   start with `io.github.konf1ikt.cuemix5.`, and the icon.

## What catalog users get

The store installs the release zip only: the plugin, not the `cuemix` CLI or the launcher.
Those users still need CueMix started with `--remote-debugging-port=9222`; the README's
"Install from the OpenDeck plugin store" section covers this. Requirements on their machine:
Node.js 22+ and `rsvg-convert`.
