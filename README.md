# champ-job-space - installers

Download builds of **champ-job-space**, the AI meeting assistant at
[champspace.in](https://champspace.in). It listens to the meeting audio playing
on your computer, transcribes the other person live, and answers with AI - on a
window screen sharing cannot see.

## Download

Get the newest build from the [**releases page**](../../releases/latest):

| Platform | File |
| --- | --- |
| macOS 13+ | `champ-job-space-<version>.dmg` |
| Windows 10/11, 64-bit | `champ-job-space-Setup-<version>.exe` |

The builds are not code-signed yet, so the first launch needs a nudge: on macOS
right-click the app and choose **Open**, and on Windows choose **More info →
Run anyway**.

## After installing

The app uses your own API keys. Create a file named `.env` containing:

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
