// Runs the extension's real txt() builder on made-up data and prints the result.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const code = src.slice(src.indexOf('  // ---------- the two files'), src.indexOf('  const FILES'));
const pad = (n) => String(n).padStart(2, '0');
const VERSION = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).version;
const meeting = { date: '2026-12-07', scheduled: '10:00 - 10:30' };
eval(code + ';globalThis.txt = txt;');
const E = (who, time, start, text) => ({ who, time, start, text });
const r = { full: true, entries: [
  E('Alex Morgan', '0:16', 16, 'Morning everyone. Let us start with the launch checklist.'),
  E('Sam Rivera', '0:29', 29, 'Design is signed off. Engineering needs one more day for testing.'),
  E('Alex Morgan', '1:47', 107, 'Fine. We hold the date and review again on Thursday.'),
  E('Sam Rivera', '1:52', 112, 'Agreed. I will send the notes after this call.'),
] };
process.stdout.write(txt('Weekly sync', r).replace(/Exported: .*Transcript Export/, 'Exported: 2026-12-07T10:42:00.000Z with Transcript Export'));
