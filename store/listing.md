# Chrome Web Store listing draft

**Name:** Transcript Export
**Summary (max 132):** Save a Teams meeting recap transcript as an AI-ready text file, a Word document or VTT, named after the meeting.
**Category:** Productivity

**Description**
Adds a Download button to the transcript in a Teams meeting recap. Choose any of three files:
- AI optimized (.txt): speaker statistics and one timed line per entry, ready to paste into an AI assistant.
- Human readable (.docx): speaker table and tidy merged turns, opens in Word.
- Hybrid (.vtt): timed cues with speaker tags.
Files are named after the meeting and its date. Everything happens in your browser: no servers, no accounts, no tracking.
Not affiliated with or endorsed by Microsoft. Teams is a trademark of Microsoft.

**Single purpose:** Export the transcript of a Teams meeting recap to a file on the user's computer.

**Permission justifications**
- downloads: saves the generated files to the user's computer.
- Host access to SharePoint /_layouts/15/ pages: the recap's transcript is displayed there, and the extension reads it.
- Host access to teams.microsoft.com and teams.cloud.microsoft: reads the meeting title and date to name the files.
- Remote code: none.
**Data usage:** collects nothing. Privacy policy: link to the hosted PRIVACY.md.
**Screenshots needed:** 1280x800, the menu open over a recap (use a test meeting, no real names or content).
