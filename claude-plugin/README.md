# Cuelyte AI for Claude

Cuelyte AI is a desktop meeting assistant that writes notes for your meetings. This plugin lets Claude read those notes, so it can do the work that comes after a meeting:

- **Follow-up emails** from what was really said and decided. You check and send them.
- **Every action item in one place:** who has to do what, and by when, from all your meetings.
- **Answers from old meetings**, such as what was decided about the budget.
- **Preparation for the next meeting** with the same team: past decisions and open tasks.

Try asking:

- "Draft a follow-up email for today's client meeting."
- "List this week's action items from my Cuelyte meetings."
- "What did we decide about the budget last month?"

## What you need

- The [Cuelyte AI app](https://www.cuelyte.com/download) on the same Mac or Windows computer, with at least one finished meeting.
- Claude Code, or Cowork in the Claude desktop app running on that computer. The plugin's tools do not work in ordinary Claude chats, on the web or on a phone, because your notes are only on your computer.
- [Node.js](https://nodejs.org) 20 or newer.

For ordinary chats in the Claude desktop app, use the extension instead: in the Cuelyte app, open Settings > Claude.

## What it does on your computer

- It starts one small program, `server/index.js`, which reads one file: `notes.json` in the Cuelyte app's data folder.
- It only reads. It never changes or deletes anything, makes no network calls, has no telemetry, and needs no password or key.
- **The notes Claude reads to answer you become part of your conversation with Claude**, so they are sent to Anthropic like anything you type there.
- It has one skill, `meeting-wrap-up`: a list of action items and a draft email for you to check. It never sends anything.

The program has no dependencies, and all of its source is in the `server` folder.

## More than one Cuelyte account

If several Cuelyte accounts are used on one computer, the plugin reads the one whose notes changed last. To choose one, set the environment variable `CUELYTE_DATA_DIR` to that account's folder, the one that contains `notes.json`:

- macOS: `~/Library/Application Support/ChampAi/local-data/users/<account>`
- Windows: `%APPDATA%\ChampAi\local-data\users\<account>`

Write the path in full, without `~` or `%APPDATA%`.

## Help

[Support](https://www.cuelyte.com/support) | [Privacy policy](https://www.cuelyte.com/privacy-policy) | hello@cuelyte.com
