<p align="center"><img src="assets/hero.png" alt="Transcript Export: download the Teams meeting transcript, even when the button is greyed out"></p>

<p align="center"><a href="https://youtu.be/PJ3nn0cHvFk"><img src="assets/video-poster.png" width="640" alt="Watch the 50-second story on YouTube"></a><br><sub>▶ <a href="https://youtu.be/PJ3nn0cHvFk">Watch the 50-second story on YouTube</a></sub></p>

## The problem

In a Teams meeting recap, the transcript's **Download** button works only for the person who ran the recording. For everyone else it is greyed out. You can read the transcript, scroll it and search it, but you can't save it.

<p align="center"><img src="assets/before-after.png" alt="Before: Download is greyed out. After: Download works."></p>

## The fix

A small Chrome extension that puts a working **Download** button where the greyed-out one was. Click it and the transcript is saved, named after the meeting and its date.

<p align="center"><img src="assets/steps.png" alt="Open the recap, click Download, get your file"></p>

## What you get

A `.txt` file by default: a metadata header, then the transcript, one line per entry. It is compact enough to paste straight into an AI assistant.

<p align="center"><img src="assets/output.png" alt="A sample .txt file: metadata header, then the transcript"></p>

Want the traditional subtitle format Teams uses? Open the **▾** next to the button and tick `.vtt`. Your choice is remembered.

| File | Contents |
|---|---|
| `.txt` (default) | Title, date, length, speakers with word counts, a complete-or-not flag, then `[m:ss] Speaker: text` lines |
| `.vtt` (optional) | Timed cues with speaker tags |

## Install

1. Download the latest release zip and unzip it, or clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the folder.
4. Restart Teams (Cmd+Q on Mac), then open a meeting **Recap** and its **Transcript** tab.
5. Click **Download**. Wait while it reads the transcript, and don't scroll or switch tabs.

If Developer mode is greyed out, your computer is managed by your organisation. Ask your IT team.

**Where it works.** Teams in Chrome: a normal tab at `teams.microsoft.com`, or Teams installed from Chrome as an app window. The native Teams app can't load Chrome extensions. Open the recap in Chrome instead: click **Watch in browser** on the recap page.

**If something is off**

| Problem | Fix |
|---|---|
| No blue button | Press Cmd+R on the recap tab, or restart Teams |
| File name says "Meeting transcript" | Reload the recap tab and try again |
| It stopped before the end | Click Download again and keep the tab in front |
| After editing the extension files | Click the reload arrow on `chrome://extensions`, then Cmd+R on the recap |

## Privacy

Nothing leaves your browser. No network requests, accounts or analytics. See [PRIVACY.md](PRIVACY.md).

Permissions: `downloads`; SharePoint `/_layouts/15/` pages (where the recap transcript is shown); `teams.microsoft.com` and `teams.cloud.microsoft` (meeting title and date only).

## Use it responsibly

The extension reads the transcript that is already on your screen. It doesn't give you access to anything you can't already see. Even so, your organisation may restrict transcript download on purpose, so check that exporting is allowed before you use or share this.

## Notes

- Transcripts are Teams' automatic transcription and can contain errors.
- A room device appears as one speaker for everyone in the room.
- Manifest V3, plain JavaScript, no build step, no libraries. The README images are built by `assets/src/build.py` from redacted crops of the Teams page.

Not affiliated with or endorsed by Microsoft. Teams is a trademark of Microsoft.

## Licence

MIT. See [LICENSE](LICENSE).
