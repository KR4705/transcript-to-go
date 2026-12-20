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

  // ---------- the two files ----------
  const wordCount = (s) => (s.match(/\S+/g) || []).length;
  const clock = (n) => (n >= 3600 ? `${Math.floor(n / 3600)}:${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}` : `${Math.floor(n / 60)}:${pad(n % 60)}`);
  const speakerStats = (entries) => {
    const by = new Map();
    for (const e of entries) {
      const s = by.get(e.who) || { name: e.who, entries: 0, words: 0, first: e.start, last: e.start };
      s.entries++; s.words += wordCount(e.text); s.last = Math.max(s.last, e.start);
      by.set(e.who, s);
    }
    const total = [...by.values()].reduce((n, s) => n + s.words, 0) || 1;
    return [...by.values()].sort((a, b) => b.words - a.words).map((s) => ({ ...s, share: s.words / total }));
  };

  // Text: a metadata header, then one line per entry: "[m:ss] Speaker: text".
  const txt = (title, r) => {
    const stats = speakerStats(r.entries);
    const words = stats.reduce((n, s) => n + s.words, 0);
    return [
      'MEETING TRANSCRIPT',
      `Title: ${title}`,
      ...(meeting.date ? [`Date: ${meeting.date}${meeting.scheduled ? ` (${meeting.scheduled})` : ''}`] : []),
      'Source: Microsoft Teams recap transcript',
      `Exported: ${new Date().toISOString()} with Transcript Export v${VERSION}`,
      `Length: ${clock(r.entries[0]?.start || 0)} to ${clock(r.entries.at(-1)?.start || 0)} of the recording, ${r.entries.length} entries, ${words} words, ${stats.length} speakers`,
      `Complete: ${r.full ? 'yes' : 'NO, the capture stopped before the end of the list'}`,
      'Speakers (most words first):',
      ...stats.map((s) => `- ${s.name}: ${s.entries} entries, ${s.words} words (${Math.round(s.share * 100)}%), first at ${clock(s.first)}, last at ${clock(s.last)}`),
      'How to read: one line per entry, "[m:ss] Speaker: text". Times are offsets from the start of the recording. Automatic transcription, may contain errors. A room device name covers everyone speaking in that room.',
      '---',
      ...r.entries.map((e) => `[${e.time}] ${e.who}: ${e.text}`)
    ].join('\n') + '\n';
  };

  // WebVTT: one cue per entry. Teams gives start times only, so each cue ends where the next begins.
  const vttTime = (s) => { const ms = Math.round(s * 1000); return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, '0')}`; };
  const vttText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/-->/g, '--&gt;');
  const vtt = (title, r) => [
    'WEBVTT', '', 'NOTE', `Title: ${title.replace(/-->/g, '- >')}`, ...(meeting.date ? [`Date: ${meeting.date}`] : []), `Exported with Transcript Export v${VERSION}. End times are estimated: the recap gives start times only.`, '',
    ...r.entries.flatMap((e, i) => {
      const next = r.entries[i + 1]?.start;
      const end = next !== undefined && next > e.start ? next : e.start + Math.max(2, Math.round(wordCount(e.text) * 0.42));
      return [String(i + 1), `${vttTime(e.start)} --> ${vttTime(end)}`, `<v ${vttText(e.who)}>${vttText(e.text)}</v>`, ''];
    })
  ].join('\n');

  const FILES = [
    { id: 'txt', label: '.txt', hint: 'Metadata header, then the transcript', ext: 'txt', type: 'text/plain;charset=utf-8', build: txt },
    { id: 'vtt', label: '.vtt', hint: 'Timed cues, like Teams\' own file', ext: 'vtt', type: 'text/vtt;charset=utf-8', build: vtt }
  ];
  const KEY = 'transcript-export-files';
  const wanted = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (Array.isArray(v) && v.some((id) => FILES.some((f) => f.id === id))) return v; } catch {} return ['txt']; };   // .txt unless chosen otherwise

  // ---------- saving ----------
  const toDataUrl = (data, type) => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(new Blob([data], { type }));
  });
  // Saved by the extension's background script; if that fails, the page's own download is the fallback.
  const save = async (name, data, type) => {
    const url = await toDataUrl(data, type);
    const res = await chrome.runtime.sendMessage({ type: 'download', name, url }).catch((e) => ({ error: e.message }));
    if (res?.ok) return res;
    if (res?.cancelled) return { cancelled: true };
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    return { ok: true, viaPage: true };
  };
  const safeName = (s) => s.replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Meeting transcript';
  const pageName = () => safeName(document.title.replace(/\s*[-|–]\s*(Microsoft )?(Stream|SharePoint|OneDrive).*$/i, '').replace(/\.(mp4|mkv|webm)$/i, '').replace(/\s*Meeting Recording\s*$/i, ''));

  // The recording page's own title is generic, so ask the Teams page around this frame for the meeting name and date.
  const PROTO = 'transcript-export-v1';
  const VERSION = chrome.runtime?.getManifest?.().version || '?';
  let meeting = { title: '', date: '', scheduled: '' };
  const askMeeting = () => new Promise((resolve) => {
    meeting = { title: '', date: '', scheduled: '' };
    if (window.parent === window) return resolve(meeting);
    const on = (e) => {
      if (e.source !== window.parent || e.data?.proto !== PROTO || e.data.kind !== 'meeting') return;
      window.removeEventListener('message', on);
      meeting = { title: e.data.title || '', date: e.data.date || '', scheduled: e.data.scheduled || '' };
      resolve(meeting);
    };
    window.addEventListener('message', on);
    window.parent.postMessage({ proto: PROTO, kind: 'ask-meeting' }, '*');
    setTimeout(() => { window.removeEventListener('message', on); resolve(meeting); }, 900);   // no answer: fall back to the page title
  });

  // ---------- the button, drawn over the disabled Download button ----------
  document.getElementById('transcript-export-host')?.remove();   // a copy left over from before an extension reload
  const host = document.createElement('div');
  host.id = 'transcript-export-host';
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647';
  host.hidden = true;
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    *{box-sizing:border-box;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
    .main,.more{position:fixed;border:0;background:#4b53bc;color:#fff;cursor:pointer;font-weight:600;white-space:nowrap;box-shadow:0 1px 2px #0003;transition:background .15s}
    .main{border-radius:8px 0 0 8px;padding:0 10px}
    .more{border-radius:0 8px 8px 0;border-left:1px solid #ffffff55;padding:0}
    .main:hover:not(:disabled),.more:hover:not(:disabled){background:#3d44a0}
    .main:disabled,.more:disabled{opacity:.7;cursor:default}
    .menu{position:fixed;width:200px;padding:6px;border-radius:10px;background:#fff;color:#1b1b1f;box-shadow:0 8px 28px #0003,0 0 0 1px #0000000f}
    .menu[hidden]{display:none}
    .menu label{display:flex;gap:8px;align-items:flex-start;padding:7px 8px;border-radius:7px;cursor:pointer}
    .menu label:hover{background:#f1f2fc}
    .menu input{margin:3px 0 0;accent-color:#4b53bc}
    .menu b{display:block;font-weight:600}.menu small{display:block;color:#6b6b76;font-size:11px}
    .tip{position:fixed;width:280px;padding:10px 12px;border-radius:10px;background:#fff;color:#1b1b1f;box-shadow:0 8px 28px #0003,0 0 0 1px #0000000f;font-size:12px;white-space:pre-line;overflow-wrap:anywhere}
    .tip[hidden]{display:none}.tip.ok{background:#eaf6ee;color:#1d5a34}.tip.bad{background:#fdeeee;color:#8a1f1f}
  </style>
  <button class="main" title="Transcript Export (browser extension)">Download</button><button class="more" title="Choose file types" aria-label="Choose file types">▾</button>
  <div class="menu" hidden>${FILES.map((f) => `<label><input type="checkbox" data-id="${f.id}"${wanted().includes(f.id) ? ' checked' : ''}><span><b>${f.label}</b><small>${f.hint}</small></span></label>`).join('')}</div>
  <div class="tip" hidden></div>`;
  const main = root.querySelector('.main'), more = root.querySelector('.more'), menu = root.querySelector('.menu'), tip = root.querySelector('.tip');
  const boxes = [...root.querySelectorAll('.menu input')];
  const chosen = () => FILES.filter((f) => boxes.find((b) => b.dataset.id === f.id).checked);
  for (const b of boxes) b.addEventListener('change', () => {
    if (!boxes.some((x) => x.checked)) b.checked = true;   // at least one file type stays ticked
    try { localStorage.setItem(KEY, JSON.stringify(chosen().map((f) => f.id))); } catch {}
  });
  more.onclick = () => { menu.hidden = !menu.hidden; };
  for (const type of ['keydown', 'keyup', 'keypress', 'click', 'mousedown', 'pointerdown']) host.addEventListener(type, (e) => e.stopPropagation());

  const say = (text, kind = '') => { tip.textContent = text; tip.className = `tip ${kind}`; tip.hidden = !text; };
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

  let busy = false;
  main.onclick = async () => {
    if (busy) return;
    busy = true; main.disabled = more.disabled = true; menu.hidden = true;
    try {
      say('Reading the transcript. Please do not scroll or switch tabs.');
      const r = await grab((n) => { main.textContent = `Reading… ${n}`; });
      if (!r.entries.length) throw new Error('No transcript entries found. Open the Transcript tab and wait for the lines to load.');
      await askMeeting();
      const title = meeting.title || pageName();
      const base = `${safeName(title)}${meeting.date && !title.includes(meeting.date) ? ` ${meeting.date}` : ''}`;
      let cancelled = false;
      const picked = chosen();
      for (const f of picked) if ((await save(`${base}.${f.ext}`, f.build(title, r), f.type)).cancelled) cancelled = true;
      if (cancelled) say('Download cancelled.', 'bad');
      else say(`Saved ${picked.map((f) => `${base}.${f.ext}`).join(' and ')} to your Downloads folder (${r.entries.length} entries).${r.full ? '' : '\nIt stopped before the end of the list. Check the end against Teams.'}`, r.full ? 'ok' : 'bad');
    } catch (e) { say(e.message, 'bad'); }
    main.textContent = 'Download'; main.disabled = more.disabled = false; busy = false;
  };
  document.addEventListener('click', (e) => { if (!e.composedPath().includes(host)) { menu.hidden = true; if (!busy) say(''); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.hidden = true; });

  // Sit exactly on top of the page's Download button, enabled or not, and follow it when the layout moves.
  // Only without any Download button do we fall back to the transcript panel's corner.
  const sync = () => {
    const dl = downloadButton();
    const dr = dl?.getBoundingClientRect();
    const pr = document.querySelector(PANE)?.getBoundingClientRect();
    const hasPane = pr && pr.width && pr.height;
    if (!dl && !hasPane) { host.hidden = true; menu.hidden = true; say(''); return; }
    const w = dl ? Math.max(dr.width, 96) : 104, h = dl ? Math.max(dr.height, 28) : 28;
    const left = dl ? dr.left - (w - dr.width) / 2 : pr.right - w - 10, top = dl ? dr.top - (h - dr.height) / 2 : pr.top + 8;
    const caret = 26;
    Object.assign(main.style, { left: `${left}px`, top: `${top}px`, width: `${w - caret}px`, height: `${h}px` });
    Object.assign(more.style, { left: `${left + w - caret}px`, top: `${top}px`, width: `${caret}px`, height: `${h}px` });
    Object.assign(menu.style, { left: `${Math.max(4, Math.min(left + w - 200, innerWidth - 204))}px`, top: `${top + h + 6}px` });
    Object.assign(tip.style, { left: `${Math.max(4, Math.min(left + w - 280, innerWidth - 284))}px`, top: `${Math.min(top + h + 6, Math.max(4, innerHeight - tip.offsetHeight - 8))}px` });
    host.hidden = false;
  };
  document.documentElement.append(host);
  setInterval(sync, 250);
  window.addEventListener('resize', sync);
  window.addEventListener('scroll', sync, true);
})();
