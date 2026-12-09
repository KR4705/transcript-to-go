# Transcript Export

A small Chrome extension for the Teams meeting recap. It adds a **Download** button over the disabled one on the transcript and saves any of three files, named after the meeting and its date:

- **AI optimized (.txt)**: speaker statistics, then one `[m:ss] Speaker: text` line per entry. Compact, for pasting into an AI assistant.
- **Human readable (.docx)**: a Word document with a speaker table and merged turns.
- **Hybrid (.vtt)**: timed cues with speaker tags.

Manifest V3, plain JavaScript, no build step, no libraries.

## Install
1. Download the release zip and unzip it, or clone this repo.
2. `chrome://extensions` > Developer mode > Load unpacked > pick the folder.
3. Open a meeting recap in Teams, go to the **Transcript** tab, click **Download ▾**.
4. Edit the file name if you like, tick the formats, then **Download** (straight to your Downloads folder) or **Save as…** (pick a location).

Do not scroll while it reads the transcript. It stops at the end of the list.

## Where it works
- **Teams in Chrome:** a normal Chrome tab at `teams.microsoft.com`, or Teams installed from Chrome as an app window (no address bar). Both load the extension.
- **The native Teams app from Microsoft does not work.** It is not Chrome and cannot load Chrome extensions. If that is what you use, open the recap in Chrome instead: click **Watch in browser** on the recap page, or open the recap at `teams.microsoft.com`.

## Privacy
Nothing leaves your browser. No network requests, accounts or analytics. See [PRIVACY.md](PRIVACY.md).
Permissions: `downloads`; SharePoint `/_layouts/15/` pages (where the recap transcript is shown); `teams.microsoft.com` and `teams.cloud.microsoft` (meeting title and date only).

## Before you share it
Teams transcript download may be switched off by your organisation. This extension reads what is on screen and so works around that button. Make sure your organisation allows it.

Not affiliated with or endorsed by Microsoft. Teams is a trademark of Microsoft.

## Notes
- Entry layout assumed: speaker name, a spoken duration ("11 minutes 34 seconds"), sometimes a time, then text.
- Room devices appear as one speaker for everyone in the room.

## Licence
MIT. Free to use and share. See [LICENSE](LICENSE).
