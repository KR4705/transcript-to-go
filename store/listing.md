# Chrome Web Store listing draft

**Name:** Transcript Export
**Summary (max 132):** Download a Teams meeting recap transcript even when Teams has the button greyed out. Saves a text file, with an optional VTT.
**Category:** Productivity

**Description**
In a Teams meeting recap, only the person who ran the recording gets a working transcript Download button. Everyone else can read the transcript but cannot save it.
Transcript Export puts a working Download button in that spot. One click saves a file named after the meeting and its date. Choose the type with the small arrow:
- .txt (default): a metadata header (title, date, length, speakers, completeness), then one timed line per entry. Ready to paste into an AI assistant.
- .vtt (optional): timed cues with speaker tags, the traditional subtitle format.
Everything happens in your browser: no servers, no accounts, no tracking.
It reads only what is already on your screen. Check that your organisation allows exporting transcripts before you use it.
Not affiliated with or endorsed by Microsoft. Teams is a trademark of Microsoft.

**Single purpose:** Export the transcript of a Teams meeting recap to a file on the user's computer.

**Permission justifications**
- downloads: saves the generated files to the user's computer.
- Host access to SharePoint /_layouts/15/ pages: the recap's transcript is displayed there, and the extension reads it.
- Host access to teams.microsoft.com and teams.cloud.microsoft: reads the meeting title and date to name the files.
- Remote code: none.
**Data usage:** collects nothing. Privacy policy: link to the hosted PRIVACY.md.
**Screenshots needed:** 1280x800, the recap with the Download button (use a test meeting, no real names or content).
