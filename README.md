# champ-job-space - installers

Builds of **champ-job-space**, the AI meeting assistant at
[champspace.in](https://champspace.in). It listens to the meeting audio playing
on your computer, transcribes the other person live, and answers with AI - on a
window screen sharing cannot see.

## Download

Get the newest build from the [**releases page**](../../releases/latest):

| Platform | File |
| --- | --- |
| macOS 13+ | `champ-job-space-<version>.dmg` |
| Windows 10/11, 64-bit | `champ-job-space-Setup-<version>.exe` |

## Read this first: your system will warn you once

The app is signed, but not yet notarised by Apple or certified for Windows
SmartScreen - those are certificates we have not bought yet. Nothing is wrong
with the download, and the warning appears only on the first launch.

### macOS

You will see:

> **"champ-job-space AI Meeting Assistant" Not Opened** - Apple could not verify
> "champ-job-space AI Meeting Assistant" is free of malware that may harm your
> Mac or compromise your privacy.

1. Drag the app into **Applications** and open it. When that dialog appears,
   click **Done** - not *Move to Bin*.
2. Open **System Settings > Privacy & Security** and scroll to the bottom. A
   line names the blocked app with an **Open Anyway** button. Click it and
   confirm with Touch ID or your password.
3. Done - the app opens normally from then on.

Right-clicking the app and choosing *Open* no longer works; Apple removed that
shortcut in macOS 15.

Prefer the terminal? This does the same thing:

```bash
xattr -dr com.apple.quarantine "/Applications/champ-job-space AI Meeting Assistant.app"
```

### Windows

SmartScreen says it protected your PC. Choose **More info**, then **Run
anyway**. The warning is about the installer; once installed the app opens
without prompts.

## After installing

The app uses your own API keys and has no account. Create a file named `.env`:

```
DEEPSEEK_API_KEY=your-deepseek-key
DEEPGRAM_API_KEY=your-deepgram-key
```

and put it in:

- **macOS** `~/Library/Application Support/champ-job-space/`
- **Windows** `%APPDATA%\champ-job-space\`

Then restart the app. Full instructions are on the
[download page](https://champspace.in/download).

## Note

This repository holds installers only - no source code. Issues and questions
are welcome here.
