(() => {
  if (window.__transcriptExport) return;
  window.__transcriptExport = true;

  const PANE = '[role="complementary"][aria-label*="transcript" i]';
  const TIME = /^\d{1,2}(?::\d{2}){1,2}$/;
  const EVENT = /\b(started|stopped) (the )?transcription\.?$/i;
  const DURATION = /^(?:(\d+) hours?)?\s*(?:(\d+) minutes?)?\s*(?:(\d+) seconds?)?$/i;
  const DURATION_TAIL = /^(.{1,80}?)\s+((?:\d+ hours?\s*)?(?:\d+ minutes?\s*)?(?:\d+ seconds?))$/i;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const pad = (n) => String(n).padStart(2, '0');

  // ---------- reading the transcript ----------
  // Each entry on the page: name, spoken duration ("11 minutes 34 seconds"), sometimes the time (11:34), then text.
  const asClock = (h, m, s) => (Number(h) ? `${Number(h)}:${pad(Number(m) || 0)}:${pad(Number(s) || 0)}` : `${Number(m) || 0}:${pad(Number(s) || 0)}`);
  const durationOf = (line) => {
    if (line.length > 40 || !/\d/.test(line)) return null;
    const m = line.match(DURATION);
    return m && (m[1] || m[2] || m[3]) ? asClock(m[1], m[2], m[3]) : null;
  };
  const parseSnapshot = (text) => {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const entries = [];
    let cur = { who: '', time: '', paras: [] };
    const flush = () => { if (cur.who || cur.paras.length) entries.push(cur); };
    const begin = (who, time) => { flush(); cur = { who, time, paras: [] }; };
    const dropInitials = () => { if (/^[A-Z]{1,2}$/.test(cur.paras.at(-1) || '')) cur.paras.pop(); };   // avatar letters
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const dur = durationOf(line);
      const tail = !dur && line.match(DURATION_TAIL);
      if (dur && i > 0) {
        const who = cur.paras.pop() || '';
        dropInitials(); begin(who, dur);
        if (TIME.test(lines[i + 1] || '')) i++;
      } else if (tail && durationOf(tail[2])) {
        dropInitials(); begin(tail[1], durationOf(tail[2]));
        if (TIME.test(lines[i + 1] || '')) i++;
      } else if (TIME.test(line) && i > 0) {
        const who = cur.paras.pop() || '';
        dropInitials(); begin(who, line);
      } else {
        const same = line.match(/^(.{1,80}?)\s+(\d{1,2}(?::\d{2}){1,2})$/);
        if (same) { dropInitials(); begin(same[1], same[2]); }
        else if (!EVENT.test(line)) cur.paras.push(line);
      }
    }
    flush();
    return entries.filter((e) => e.who || e.paras.length);
  };
  // Join paragraph lists seen in overlapping snapshots without repeating or losing lines.
  const mergeParas = (a, b) => {
    if (!b.length) return a;
    for (let k = Math.min(a.length, b.length); k > 0; k--) if (a.slice(-k).join('\n') === b.slice(0, k).join('\n')) return a.concat(b.slice(k));
    for (let k = Math.min(a.length, b.length); k > 0; k--) if (b.slice(-k).join('\n') === a.slice(0, k).join('\n')) return b.concat(a.slice(k));
    return a.join('\n').includes(b.join('\n')) ? a : a.concat(b);
  };

  const scrollable = (el) => el.scrollHeight > el.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(el).overflowY);
  const listElement = () => document.querySelector(`${PANE} [role="list"]`);
  // The element that really scrolls may be the list, a parent or a child: pick the one that moves.
  const pickScroller = (list) => {
    const root = list.closest(PANE) || list.parentElement || list;
    const cands = new Set([list]);
    for (let el = list.parentElement; el && el !== document.documentElement; el = el.parentElement) { cands.add(el); if (el === root) break; }
    for (const el of root.querySelectorAll('*')) cands.add(el);
    const sorted = [...cands].filter(scrollable).sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
    for (const el of sorted) {
      const was = el.scrollTop;
      el.scrollTop = was + 40;
      const moved = el.scrollTop !== was;
      el.scrollTop = was;
      if (moved) return el;
    }
    return list;
  };

  // After a scroll, continue as soon as the list has redrawn (its text changed) and settled; give up after `max` ms, as before.
  const settle = async (box, max) => {
    const before = box.innerText, t0 = Date.now();
    while (Date.now() - t0 < max) {
      await wait(50);
      if (box.innerText !== before) { await wait(60); return; }
    }
  };

  const grab = async (onProgress) => {
    const list = listElement();
    if (!list) throw new Error('Open the Transcript tab first.');
    const box = pickScroller(list);
    const order = [], byKey = new Map();
    const collect = () => {
      let last = null;
      for (const e of parseSnapshot(box.innerText)) {
        if (!e.who) { if (last) last.paras = mergeParas(last.paras, e.paras); continue; }   // continues the entry above
        const key = `${e.who}|${e.time}`;
        let known = byKey.get(key);
        if (!known) { known = { who: e.who, time: e.time, paras: [] }; byKey.set(key, known); order.push(known); }
        known.paras = mergeParas(known.paras, e.paras);
        last = known;
      }
    };
    const started = Date.now(), was = box.scrollTop;
    for (let i = 0, same = 0, h0 = -1; i < 40 && same < 2; i++) { box.scrollTop = 0; await wait(250); same = box.scrollHeight === h0 ? same + 1 : 0; h0 = box.scrollHeight; }
    let full = false, stalls = 0, shown = -1;
    for (let i = 0; i < 3000 && Date.now() - started < 10 * 60 * 1000; i++) {
      collect();
      if (byKey.size !== shown) { shown = byKey.size; onProgress(shown); }
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) { full = true; break; }
      const before = box.scrollTop;
      box.scrollTop += Math.max(100, box.clientHeight * 0.6);
      await settle(box, 400);
      stalls = box.scrollTop === before ? stalls + 1 : 0;
      if (stalls >= 3) break;                      // nothing moves: stop instead of looping
    }
    collect();
    box.scrollTop = was;
    const entries = order.filter((e) => e.paras.length).map((e) => ({ who: e.who, time: e.time, start: e.time.split(':').reduce((n, x) => n * 60 + Number(x), 0), text: e.paras.join(' ') }));
    entries.sort((a, b) => a.start - b.start);
    return { full, entries };
  };

  // ---------- the files ----------
  const wordCount = (s) => (s.match(/\S+/g) || []).length;
  const clock = (n) => (n >= 3600 ? `${Math.floor(n / 3600)}:${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}` : `${Math.floor(n / 60)}:${pad(n % 60)}`);
  const speakerStats = (entries) => {
    const by = new Map();
    for (const e of entries) {
      const s = by.get(e.who) || { name: e.who, entries: 0, words: 0, firstAtSeconds: e.start, lastAtSeconds: e.start };
      s.entries++; s.words += wordCount(e.text); s.lastAtSeconds = Math.max(s.lastAtSeconds, e.start);
      by.set(e.who, s);
    }
    const total = [...by.values()].reduce((n, s) => n + s.words, 0) || 1;
    return [...by.values()].sort((a, b) => b.words - a.words).map((s) => ({ ...s, share: Number((s.words / total).toFixed(3)) }));
  };
  const md = (s) => s.replace(/</g, '&lt;').replace(/^(\s*)([#>*+-]|\d+[.)])(\s)/, '$1\\$2$3');
  const cell = (s) => String(s).replace(/\|/g, '\\|');
  const paragraphs = (text) => {            // split long speech at sentence ends
    const out = [];
    let cur = '';
    for (const s of text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [text]) {
      cur += s;
      if (cur.length > 650) { out.push(cur.trim()); cur = ''; }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };

  // Readable: consecutive entries by one speaker become one turn.
  const readable = (title, r, via = '') => {
    const turns = [];
    for (const e of r.entries) {
      const last = turns.at(-1);
      if (last && last.who === e.who) last.text += ` ${e.text}`;
      else turns.push({ who: e.who, start: e.start, text: e.text });
    }
    const stats = speakerStats(r.entries);
    const end = r.entries.at(-1)?.start || 0;
    return [
      `# ${md(title)}`, '',
      `> ${meeting.date ? `${meeting.date}${meeting.scheduled ? `, ${meeting.scheduled}` : ''} · ` : ''}Transcript · ${stats.length} speakers · ${turns.length} turns · runs to ${clock(end)} · exported ${new Date().toLocaleDateString('en-CA')}`, '',
      ...(r.full ? [] : ['> **Incomplete.** The list stopped scrolling early; check the end against Teams.', '']),
      '## Speakers', '', '| Speaker | Turns | Words | Share |', '|---|---:|---:|---:|',
      ...stats.map((s) => `| ${cell(s.name)} | ${turns.filter((t) => t.who === s.name).length} | ${s.words} | ${Math.round(s.share * 100)}% |`), '',
      ...(stats.some((s) => /hub|room|device|surface/i.test(s.name)) ? ['> A room device is labelled as one speaker for everyone talking in that room.', ''] : []),
      '## Transcript', '',
      ...turns.flatMap((t) => [`**${md(t.who)}** · \`${clock(t.start)}\``, '', ...paragraphs(t.text).flatMap((p) => [md(p), '']), '']),
      '---', `_Exported with Transcript Export v${VERSION}. ${via}_`
    ].join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
  };

  // AI-ready: every entry as Teams shows it, with exact times and statistics; nothing merged or dropped.
  const aiReady = (title, r, via = '') => {
    let turn = 0;
    const entries = r.entries.map((e, i) => {
      if (i === 0 || r.entries[i - 1].who !== e.who) turn++;
      return { i: i + 1, turn, speaker: e.who, start: e.time, startSeconds: e.start, endSeconds: r.entries[i + 1]?.start ?? null, words: wordCount(e.text), text: e.text };
    });
    return JSON.stringify({
      schema: 'meeting-transcript/1',
      generator: `Transcript Export v${VERSION}`,
      meeting: {
        title, nameSource: via, date: meeting.date || null, scheduled: meeting.scheduled || null, source: 'Microsoft Teams recap transcript', exportedAt: new Date().toISOString(),
        complete: r.full, entryCount: entries.length, turnCount: turn, wordCount: entries.reduce((n, e) => n + e.words, 0),
        lastEntryStartSeconds: r.entries.at(-1)?.start ?? 0
      },
      speakers: speakerStats(r.entries),
      notes: [
        'Times are offsets in seconds from the start of the recording, not clock times.',
        'endSeconds is the start of the next entry (null for the last one); it is not the end of speech.',
        'Entries are as Teams shows them. turn groups consecutive entries by the same speaker.',
        'The speaker is the Teams account or device name. A room device covers everyone speaking in that room.',
        'The text is Teams automatic transcription and may contain errors.'
      ],
      entries
    }, null, 1) + '\n';
  };

  // Consecutive entries by one speaker become one turn.
  const turnsOf = (entries) => {
    const turns = [];
    for (const e of entries) {
      const last = turns.at(-1);
      if (last && last.who === e.who) last.text += ` ${e.text}`;
      else turns.push({ who: e.who, start: e.start, text: e.text });
    }
    return turns;
  };

  // WebVTT subtitles: one cue per entry. Teams shows start times only, so each cue ends where the next begins.
  const vttTime = (s) => { const ms = Math.round(s * 1000); return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, '0')}`; };
  const vttText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/-->/g, '--&gt;');
  const vtt = (title, r, via = '') => [
    'WEBVTT', '', 'NOTE', `Title: ${title.replace(/-->/g, '- >')}`, `Exported with Transcript Export v${VERSION}. End times are estimated: the recap gives start times only.`, '',
    ...r.entries.flatMap((e, i) => {
      const next = r.entries[i + 1]?.start;
      const end = next !== undefined && next > e.start ? next : e.start + Math.max(2, Math.round(wordCount(e.text) * 0.42));
      return [String(i + 1), `${vttTime(e.start)} --> ${vttTime(end)}`, `<v ${vttText(e.who)}>${vttText(e.text)}</v>`, ''];
    })
  ].join('\n');

  // AI text: compact, one line per entry. For pasting into Copilot Chat; far fewer tokens than the JSON.
  const aiText = (title, r, via = '') => {
    const stats = speakerStats(r.entries);
    const words = stats.reduce((n, s) => n + s.words, 0);
    return [
      `MEETING TRANSCRIPT: ${title}`,
      meeting.date ? `Date: ${meeting.date}${meeting.scheduled ? ` (${meeting.scheduled})` : ''}` : '',
      `Covers ${clock(r.entries[0]?.start || 0)} to ${clock(r.entries.at(-1)?.start || 0)} of the recording. ${r.entries.length} entries, ${words} words, ${stats.length} speakers.${r.full ? '' : ' INCOMPLETE: the capture stopped early.'}`,
      'Speakers (most words first):',
      ...stats.map((s) => `- ${s.name}: ${s.entries} entries, ${s.words} words (${Math.round(s.share * 100)}%), first at ${clock(s.firstAtSeconds)}, last at ${clock(s.lastAtSeconds)}`),
      'How to read this: one line per transcript entry, written "[m:ss] Speaker: text". Times are offsets from the start of the recording. It is automatic transcription and may contain errors. A room device name covers everyone speaking in that room.',
      '---',
      ...r.entries.map((e) => `[${e.time}] ${e.who}: ${e.text}`),
      '---', `Exported with Transcript Export v${VERSION}. ${via}`
    ].filter((l) => l !== '').join('\n') + '\n';
  };

  // Word document, built by hand: a .docx is a zip of a few XML files. No libraries.
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const X = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const wRun = (t, o = {}) => `<w:r>${o.b || o.i || o.color || o.size ? `<w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}${o.size ? `<w:sz w:val="${o.size}"/>` : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${X(t)}</w:t></w:r>`;
  const wPara = (runs, style = '', extra = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>${runs}</w:p>`;
  const wTable = (rows, widths) => `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map((row, i) => `<w:tr>${row.map((c, j) => `<w:tc><w:tcPr><w:tcW w:w="${widths[j]}" w:type="dxa"/></w:tcPr>${wPara(wRun(c, { b: i === 0 }))}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;

  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const zipStore = (files) => {            // zip with no compression: simple and valid
    const enc = new TextEncoder(), parts = [], central = [];
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]]
        .forEach(([at, v, n]) => (n === 4 ? local.setUint32(at, v, true) : local.setUint16(at, v, true)));
      const cen = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, offset, 4]]
        .forEach(([at, v, n]) => (n === 4 ? cen.setUint32(at, v, true) : cen.setUint16(at, v, true)));
      parts.push(new Uint8Array(local.buffer), name, data);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const size = central.reduce((n, p) => n + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: DOCX });
  };

  const docx = (title, r, via = '') => {
    const turns = turnsOf(r.entries), stats = speakerStats(r.entries);
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const body = [
      wPara(wRun(title), 'Title'),
      wPara(wRun(`${meeting.date ? `${meeting.date}${meeting.scheduled ? `, ${meeting.scheduled}` : ''} · ` : ''}${stats.length} speakers · ${turns.length} turns · runs to ${clock(r.entries.at(-1)?.start || 0)}`, { color: '666666' })),
      ...(r.full ? [] : [wPara(wRun('Incomplete: the list stopped scrolling early. Check the end against Teams.', { b: true, color: 'B00020' }))]),
      wPara(wRun('Speakers'), 'Heading1', '<w:keepNext/>'),
      wTable([['Speaker', 'Turns', 'Words', 'Share'], ...stats.map((s) => [s.name, String(turns.filter((t) => t.who === s.name).length), String(s.words), `${Math.round(s.share * 100)}%`])], [4400, 1500, 1500, 1500]),
      ...(stats.some((s) => /hub|room|device|surface/i.test(s.name)) ? [wPara(wRun('A room device is labelled as one speaker for everyone talking in that room.', { i: true, color: '666666' }))] : []),
      wPara(wRun('Transcript'), 'Heading1', '<w:keepNext/>'),
      ...turns.flatMap((t) => [
        wPara(wRun(t.who, { b: true }) + wRun(`   ${clock(t.start)}`, { color: '888888', size: 18 }), '', '<w:keepNext/><w:spacing w:before="200" w:after="40"/>'),
        ...paragraphs(t.text).map((p) => wPara(wRun(p)))
      ]),
      wPara(wRun(`Exported with Transcript Export v${VERSION}. ${via}`, { i: true, color: '888888', size: 18 }), '', '<w:spacing w:before="360"/>')
    ].join('');
    const styles = `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
      + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>`
      + `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>`
      + `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="4B53BC"/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zipStore([
      { name: '[Content_Types].xml', text: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>` },
      { name: '_rels/.rels', text: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
      { name: 'word/_rels/document.xml.rels', text: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'word/styles.xml', text: head + styles },
      { name: 'word/document.xml', text: `${head}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>` }
    ]);
  };

  // The menu offers three files. readable() (Markdown) and aiReady() (JSON) above are parked: add them back here to offer them again.
  const FORMATS = [
    { id: 'txt', label: 'AI optimized (.txt)', hint: 'Every entry with exact times and speaker stats. Paste into Copilot.', suffix: 'ai', ext: 'txt', type: 'text/plain;charset=utf-8', build: aiText, on: true },
    { id: 'docx', label: 'Human readable (.docx)', hint: 'Speaker table and merged turns. Opens in Word.', suffix: 'readable', ext: 'docx', type: DOCX, build: docx, on: true },
    { id: 'vtt', label: 'Hybrid (.vtt)', hint: 'Timed cues: video players can show it and it reads as plain text.', suffix: 'subtitles', ext: 'vtt', type: 'text/vtt;charset=utf-8', build: vtt }
  ];

  // ---------- saving ----------
  const toDataUrl = (data, type) => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(new Blob([data], { type }));
  });
  // Returns what really happened: saved (with the real path and size), cancelled, or handed to the page's own download.
  const save = async (name, data, type, saveAs) => {
    const url = await toDataUrl(data, type);
    const res = await chrome.runtime.sendMessage({ type: 'download', name, url, saveAs }).catch((e) => ({ error: e.message }));
    if (res?.ok) return { name, ...res };
    if (res?.cancelled) return { name, cancelled: true };
    const a = Object.assign(document.createElement('a'), { href: url, download: name });   // fallback
    document.body.append(a); a.click(); a.remove();
    return { name, viaPage: true, why: res?.error || '' };
  };
  const safeName = (s) => s.replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Meeting transcript';

  // ---------- the button, drawn over the disabled Download button ----------
  document.getElementById('transcript-export-host')?.remove();   // a copy left over from before an extension reload
  const host = document.createElement('div');
  host.id = 'transcript-export-host';
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647';
  host.hidden = true;
  const root = host.attachShadow({ mode: 'open' });
  let remembered = null;
  try { remembered = JSON.parse(localStorage.getItem('transcript-export-formats') || 'null')?.filter((id) => FORMATS.some((f) => f.id === id)); } catch {}
  if (!remembered?.length) remembered = null;
  const formatRows = `${FORMATS.map((f) =>
    `<label class="fmt"><input type="checkbox" data-id="${f.id}"${(remembered ? remembered.includes(f.id) : f.on) ? ' checked' : ''}><span><b>${f.label}</b><small>${f.hint}</small></span></label>`).join('')}`;
  root.innerHTML = `<style>
    *{box-sizing:border-box;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
    .main{position:fixed;display:flex;align-items:center;justify-content:center;gap:6px;border:0;border-radius:8px;background:#4b53bc;color:#fff;cursor:pointer;padding:0 12px;font-weight:600;white-space:nowrap;box-shadow:0 1px 2px #0003;transition:background .15s}
    .main:hover{background:#3d44a0}
    .menu{position:fixed;width:320px;max-height:calc(100vh - 16px);overflow:auto;background:#fff;color:#1b1b1f;border-radius:14px;box-shadow:0 12px 40px #0003,0 0 0 1px #0000000f;padding:16px}
    .menu[hidden]{display:none}
    h1{font-size:15px;font-weight:650;margin:0 0 12px;letter-spacing:-.01em}
    .lbl{display:block;font-size:11px;font-weight:600;color:#6b6b76;text-transform:uppercase;letter-spacing:.05em;margin:0 0 6px}
    input[type=text]{width:100%;border:1px solid #dcdce3;border-radius:8px;padding:8px 10px;background:#fafafc;outline:0;transition:border-color .15s,box-shadow .15s}
    input[type=text]:focus{border-color:#4b53bc;box-shadow:0 0 0 3px #4b53bc22;background:#fff}
    .note{display:block;color:#8a8a96;font-size:11px;margin:5px 0 14px}
    .fmt{display:flex;gap:10px;align-items:center;padding:9px 11px;border:1px solid #e6e6ec;border-radius:10px;margin-bottom:8px;cursor:pointer;transition:border-color .15s,background .15s}
    .fmt:hover{background:#f7f7fb}
    .fmt:has(input:checked){border-color:#4b53bc;background:#f1f2fc}
    .fmt input{appearance:none;flex:none;width:18px;height:18px;margin:0;border:1.5px solid #b9b9c4;border-radius:5px;display:grid;place-content:center;background:#fff;cursor:pointer}
    .fmt input:checked{background:#4b53bc;border-color:#4b53bc}
    .fmt input:checked::after{content:"";width:9px;height:5px;border:2px solid #fff;border-top:0;border-right:0;transform:rotate(-45deg) translate(1px,-1px)}
    .fmt b{display:block;font-weight:600}.fmt small{display:block;color:#6b6b76;font-size:12px}
    .acts{display:flex;gap:8px;margin-top:14px}
    .acts button{flex:1;border-radius:9px;padding:9px 10px;font-weight:600;cursor:pointer;transition:background .15s}
    .acts button:disabled{opacity:.5;cursor:default}
    .go{border:0;background:#4b53bc;color:#fff}.go:hover:not(:disabled){background:#3d44a0}
    .as{border:1px solid #cfd0e6;background:#fff;color:#3d44a0}.as:hover:not(:disabled){background:#f1f2fc}
    .status{margin-top:12px;padding:10px 12px;border-radius:10px;background:#f3f3f7;color:#3a3a44;white-space:pre-line;overflow-wrap:anywhere;font-size:12px}
    .status:empty{display:none}.status.ok{background:#eaf6ee;color:#1d5a34}.status.bad{background:#fdeeee;color:#8a1f1f}
    button.link{border:0;background:none;color:#4b53bc;cursor:pointer;padding:0;margin-top:10px;font-size:12px}.link:hover{text-decoration:underline}.link[hidden]{display:none}
  </style>
  <button class="main" title="Transcript Export (browser extension)">Download ▾</button>
  <div class="menu" hidden>
    <h1>Export transcript</h1>
    <span class="lbl">File name</span>
    <input type="text" placeholder="File name">
    <small class="note"></small>
    <span class="lbl">Formats</span>
    ${formatRows}
    <div class="acts"><button class="go">Download</button><button class="as">Save as…</button></div>
    <div class="status"></div>
    <button class="link" hidden>Read the transcript again</button>
  </div>`;
  const main = root.querySelector('.main'), menu = root.querySelector('.menu'), nameInput = root.querySelector('input[type=text]'), noteEl = root.querySelector('.note'), statusEl = root.querySelector('.status'), again = root.querySelector('.link'), goBtn = root.querySelector('.go'), asBtn = root.querySelector('.as');
  for (const type of ['keydown', 'keyup', 'keypress', 'click', 'mousedown', 'pointerdown']) host.addEventListener(type, (e) => e.stopPropagation());
  let saved = false;      // true after a successful save: the button then reads "Download again"
  const chosen = () => FORMATS.filter((f) => root.querySelector(`[data-id="${f.id}"]`).checked);
  const countChosen = () => { const n = chosen().length; goBtn.disabled = asBtn.disabled = !n || busy; goBtn.textContent = `${saved ? 'Download again' : 'Download'}${n > 1 ? ` (${n} files)` : ''}`; try { localStorage.setItem('transcript-export-formats', JSON.stringify(chosen().map((f) => f.id))); } catch {} };
  for (const c of root.querySelectorAll('.fmt input')) c.addEventListener('change', () => { saved = false; countChosen(); });

  const isDisabled = (el) => el.disabled || el.getAttribute('aria-disabled') === 'true';
  // Find the page's own Download control wherever it is: by text, aria-label, title or data-tid. Visible and button-sized only.
  const isDownload = (b) => /^\s*download\b/i.test(b.textContent) || /download/i.test(`${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''} ${b.getAttribute('data-tid') || ''}`);
  const downloadButton = () => {
    const found = [...document.querySelectorAll('button,[role="button"],[role="menuitem"],a[role="button"]')].filter((b) => {
      if (host.contains(b) || !isDownload(b)) return false;
      const r = b.getBoundingClientRect();
      return r.width >= 20 && r.height >= 16 && r.width < 260 && r.height < 80 && r.bottom > 0 && r.top < innerHeight;
    });
    const pane = document.querySelector(PANE)?.getBoundingClientRect();
    if (pane && found.length > 1) {          // several: take the one closest to the transcript panel
      const d = (b) => { const r = b.getBoundingClientRect(); return Math.hypot(Math.max(pane.left - r.right, r.left - pane.right, 0), Math.max(pane.top - r.bottom, r.top - pane.bottom, 0)); };
      found.sort((a, b) => d(a) - d(b));
    }
    return found[0];
  };

  // The recording page's own title is generic, so ask the Teams page around this frame for the meeting name and date.
  const PROTO = 'transcript-export-v1';
  const VERSION = chrome.runtime?.getManifest?.().version || '?';
  let meeting = { title: '', date: '', scheduled: '', note: 'Asking the Teams page for the meeting name...' };
  const askMeeting = () => new Promise((resolve) => {
    const done = (m) => { meeting = m; noteEl.textContent = m.note; resolve(m); };
    if (window.parent === window) return done({ title: '', date: '', scheduled: '', note: 'Name from this page title (no Teams page around it).' });
    const on = (e) => {
      if (e.source !== window.parent || e.data?.proto !== PROTO || e.data.kind !== 'meeting') return;
      window.removeEventListener('message', on);
      const f = e.data.found || {};
      done({
        title: e.data.title || '', date: e.data.date || '', scheduled: e.data.scheduled || '',
        note: e.data.title
          ? `Name from the Teams ${f.titleFrom}. Date: ${e.data.date ? `from the ${f.dateFrom}` : 'not found'}.`
          : 'The Teams page answered but has no meeting title. Using this page title.'
      });
    };
    window.addEventListener('message', on);
    window.parent.postMessage({ proto: PROTO, kind: 'ask-meeting' }, '*');
    setTimeout(() => {
      window.removeEventListener('message', on);
      if (meeting.note.startsWith('Asking') || !meeting.title) done({ title: '', date: '', scheduled: '', note: 'No answer from the Teams page. Reload the recap tab (Cmd+R) or restart Teams so the Teams part of this extension loads. Using this page title.' });
      else resolve(meeting);
    }, 900);
  });
  let nameEdited = false;
  nameInput.addEventListener('input', () => { nameEdited = true; saved = false; countChosen(); });

  let busy = false, cache = null, reads = 0;
  const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const leaf = (p, up = 0) => String(p).split(/[\\/]/).filter(Boolean).at(-1 - up) || '';
  const folderOf = (p) => String(p).replace(/[\\/][^\\/]*$/, '');
  countChosen();
  const setStatus = (t, kind = '') => { statusEl.textContent = t; statusEl.className = `status ${kind}`; };
  const pageName = () => safeName(document.title.replace(/\s*[-|–]\s*(Microsoft )?(Stream|SharePoint|OneDrive).*$/i, '').replace(/\.(mp4|mkv|webm)$/i, '').replace(/\s*Meeting Recording\s*$/i, ''));

  const clock2 = (t) => new Date(t).toTimeString().slice(0, 8);
  again.onclick = () => { cache = null; again.hidden = true; setStatus('The next download will read the transcript again.'); };
  const run = async (saveAs) => {
    if (busy) return;
    const picked = chosen();
    if (!picked.length) return setStatus('Tick at least one format.', 'bad');
    busy = true; countChosen();
    try {
      setStatus('Reading the transcript. Please do not scroll or switch tabs.');
      const reused = !!cache && Date.now() - cache.at < 10 * 60 * 1000;   // a recap does not change, so reuse the read
      if (!reused) {
        const began = Date.now();
        cache = { ...(await grab((n) => setStatus(`Reading the transcript: ${n} entries so far. Please do not scroll or switch tabs.`))), at: Date.now(), took: Math.round((Date.now() - began) / 1000), n: ++reads };
      }
      if (!cache.entries.length) throw new Error('No transcript entries found. Open the Transcript tab and wait for the lines to load.');
      await askMeeting();
      const title = nameInput.value.trim() || meeting.title || pageName();
      const base = `${safeName(title)}${meeting.date && !title.includes(meeting.date) ? ` ${meeting.date}` : ''}`;
      const results = [];
      for (const f of picked) results.push(await save(`${base} - ${f.suffix}.${f.ext}`, await f.build(title, cache, meeting.note), f.type, saveAs));
      const ok = results.filter((r) => r.ok), viaPage = results.filter((r) => r.viaPage), cancelled = results.filter((r) => r.cancelled);
      const tail = `${cache.entries.length} entries${cache.full ? '' : '. It stopped before the end of the list; check the end'}.`;
      const lines = [
        ...ok.map((r) => `✔ ${leaf(r.path)} (${kb(r.bytes)})`),
        ...viaPage.map((r) => `• ${r.name}: handed to Chrome${r.why ? ` (${r.why})` : ''}`),
        ...cancelled.map((r) => `✖ ${r.name}: cancelled`)
      ];
      const where = ok.length ? `Saved in ${folderOf(ok.at(-1).path)}` : viaPage.length ? "Sent to Chrome's downloads" : 'Nothing saved';
      setStatus([where, ...lines, tail].join('\n'), ok.length || viaPage.length ? 'ok' : 'bad');
      saved = ok.length > 0 || viaPage.length > 0;
      again.hidden = false;
    } catch (e) { setStatus(e.message, 'bad'); }
    busy = false; countChosen();
  };

  main.onclick = async () => {
    menu.hidden = !menu.hidden; sync();
    if (menu.hidden || nameEdited) return;
    nameInput.value = pageName();
    await askMeeting();
    if (!nameEdited) nameInput.value = meeting.title || pageName();
  };
  goBtn.onclick = () => run(false);
  asBtn.onclick = () => run(true);
  document.addEventListener('click', (e) => { if (!menu.hidden && !e.composedPath().includes(host)) menu.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.hidden = true; });

  // Sit exactly on top of the page's Download button, enabled or not, and follow it when the layout moves.
  // Only without any Download button do we fall back to the transcript panel's corner.
  const sync = () => {
    const dl = downloadButton();
    const dr = dl?.getBoundingClientRect();
    const pr = document.querySelector(PANE)?.getBoundingClientRect();
    const hasPane = pr && pr.width && pr.height;
    if (!dl && !hasPane) { host.hidden = true; menu.hidden = true; return; }
    const w = dl ? Math.max(dr.width, 96) : 104, h = dl ? Math.max(dr.height, 28) : 28;
    const left = dl ? dr.left - (w - dr.width) / 2 : pr.right - w - 10, top = dl ? dr.top - (h - dr.height) / 2 : pr.top + 8;
    Object.assign(main.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
    Object.assign(menu.style, { left: `${Math.max(4, Math.min(left + w - 320, innerWidth - 324))}px`, top: `${Math.min(top + h + 6, Math.max(4, innerHeight - menu.offsetHeight - 8))}px` });
    host.hidden = false;
  };
  document.documentElement.append(host);
  setInterval(sync, 250);
  window.addEventListener('resize', sync);
  window.addEventListener('scroll', sync, true);
})();
