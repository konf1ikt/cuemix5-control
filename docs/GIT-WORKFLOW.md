# Git workflow and long-term preservation

## The core rule

This repository is the source of truth for our controller code and project notes. The installed CueMix application is a separate, replaceable dependency. Do not make the installed application directory the Git repository, and do not commit the full CueMix installation or a complete extraction of `app.asar`.

Keep a read-only extraction of each CueMix version outside this repository. Record the CueMix version and the SHA-256 hash of its `resources/app.asar` in the project notes. That lets us identify exactly which application build we inspected without copying the whole application into every Git commit.

## Suggested layout

```text
~/Projects/
├── cuemix5-control/                 # Git repository; our code and notes
│   ├── .gitignore
│   ├── README.md
│   ├── src/
│   ├── docs/
│   └── reference/
└── _cuemix-reference/               # local-only application snapshots
    └── CueMix5-1.0.0/
        ├── app/                     # extracted app.asar; do not commit
        └── app.asar.sha256
```

The `.gitignore` excludes ASAR archives, unpacked app directories, dependencies, generated output, credentials, and common raw packet-capture formats. The archived text capture already in `reference/` remains included because it is a small, intentional research artifact.

## First-time setup

After extracting `cuemix5-control-project.zip` into `~/Projects/`:

```bash
cd "$HOME/Projects/cuemix5-control"
git init -b main
git status --short
git add .gitignore README.md SHA256SUMS.txt src docs reference
git diff --cached --stat
git commit -m "Recover CueMix 5 control project"
```

Review the staged file list before committing. It should contain this project’s source, notes, and intentionally retained reference capture. It should not contain `app.asar`, an extracted CueMix application tree, credentials, or unrelated files.

If Git does not yet know your author identity, configure it once:

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

Use the email associated with the Git hosting account if you want hosted commits attributed to that account. You can instead set these values for this repository only by omitting `--global`.

## Compare the existing installed script before changing anything

The screenshot shows a `motu_control.js` beside the installed app bundle. Do not overwrite it yet. Compare it with the recovered historical source first:

```bash
APP_ROOT="$HOME/Projects/com.motu.CueMix5-1.0.0"
REPO="$HOME/Projects/cuemix5-control"

diff -u "$APP_ROOT/motu_control.js" "$REPO/src/motu-control.js"
sha256sum "$APP_ROOT/motu_control.js" "$REPO/src/motu-control.js"
```

A non-zero `diff` result simply means the files differ. Save the output or make a copy of the installed file before deciding which version should become the maintained source. The screenshot alone cannot establish whether the file is loaded by CueMix or how it is wired into the app.

## Inspect `app.asar` without modifying the installation

First check the Node.js version and whether an `asar` command is already available:

```bash
node --version
command -v asar || true
```

The current official `@electron/asar` package requires Node.js 22.12.0 or later. Its CLI supports `list` and `extract`. If your installed Node version meets that requirement, you can use `npx` without installing the CLI globally:

```bash
APP_ROOT="$HOME/Projects/com.motu.CueMix5-1.0.0"
REF_ROOT="$HOME/Projects/_cuemix-reference/CueMix5-1.0.0"
mkdir -p "$REF_ROOT"

npx --yes @electron/asar list "$APP_ROOT/resources/app.asar" | less

sha256sum "$APP_ROOT/resources/app.asar" | awk '{print $1}' > "$REF_ROOT/app.asar.sha256"
npx --yes @electron/asar extract \
  "$APP_ROOT/resources/app.asar" \
  "$REF_ROOT/app"
```

If the `npx` command reports an engine/version problem, update or select a compatible Node.js version, or use an already installed compatible `asar` CLI. Do not experiment by repacking or replacing the installed `app.asar`.

Keep `_cuemix-reference` outside the Git repository. When CueMix updates, extract the new version into a new version-labelled directory and record its app version and archive hash. Compare the new extracted source with the previous snapshot to identify upstream changes.

## Add a second copy off the machine

A Git repository on one drive is version history, not a complete backup. Create an **empty private remote repository** on a hosting service, then connect and push it:

```bash
git remote add origin git@github.com:YOUR-ACCOUNT/cuemix5-control.git
git push -u origin main
```

Use the HTTPS remote URL instead if that is how you authenticate. Keep the remote private: the project contains reverse-engineering notes and a device traffic capture, and the extracted CueMix application itself should not be uploaded.

For an additional independent backup, periodically copy the repository (including its `.git` directory) to a separate disk or a private server/NAS. A remote Git host plus a second backup location protects against losing the workstation and the local drive together.

## Normal work cycle

```bash
git status
git diff
git add -p
git diff --cached
git commit -m "Describe the specific change"
git push
```

Use `git add -p` to stage only the hunks you intend to keep. Commit small logical changes with useful messages. Before risky CueMix experiments, make a commit so you can return to a known state with `git log` or `git restore`.

## What belongs in Git

- Controller code we write or intentionally modify.
- Human-written setup, protocol, matrix, and test notes.
- Small, selected captures or fixtures needed to reproduce an investigation.
- A record of CueMix versions and `app.asar` hashes that were inspected.

## What should stay out of Git

- The entire installed CueMix directory.
- Full extracted vendor application trees and `app.asar` archives.
- Node dependencies and generated build output.
- Credentials, tokens, private keys, and local environment files.
- Unfiltered or very large packet captures unless we deliberately decide they are necessary.
