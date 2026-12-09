// Runs on the Teams page only. Answers "what meeting is this?" for the transcript frame below it:
// reads the meeting title and date from the page, nothing else.
(() => {
  if (window !== window.top) return;
  const PROTO = 'transcript-export-v1';
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const text = (sel) => clean(document.querySelector(sel)?.textContent);
  const GENERIC = /^(chat|microsoft teams|teams|calendar|recap|meeting|activity|files)$/i;
  const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
  const DATE = new RegExp(`(?:(${MONTHS}) (\\d{1,2}), (\\d{4}))|(?:(\\d{1,2}) (${MONTHS}) (\\d{4}))`);
  const TIMES = /(\d{1,2}:\d{2}(?:\s?[AP]M)?)\s*[-–]\s*(\d{1,2}:\d{2}(?:\s?[AP]M)?)/i;

  const read = () => {
    const titleEl = text('[data-tid="chat-title"]');
    const tabTitle = clean(document.title.replace(/^\(\d+\)\s*/, '').split('|').map((s) => s.trim()).filter((s) => s && !GENERIC.test(s))[0]);
    const title = titleEl && titleEl.length <= 200 ? titleEl : tabTitle;
    // The meeting date and time sit in the recap header; look there first, then in the whole recap panel.
    const spots = ['[data-tid="chat-meeting-details"]', '[data-tid="intelligent-recap-header"]', '[data-tid="meeting-recap-main-panel"]'];
    let date = '', scheduled = '', where = '';
    for (const sel of spots) {
      const t = clean(document.querySelector(sel)?.innerText).slice(0, 4000);
      const d = t.match(DATE);
      if (!d) continue;
      const parsed = new Date(d[1] ? `${d[1]} ${d[2]}, ${d[3]}` : `${d[5]} ${d[4]}, ${d[6]}`);
      if (isNaN(parsed)) continue;
      date = parsed.toLocaleDateString('en-CA');
      const tm = t.slice(d.index).match(TIMES);
      scheduled = tm ? `${tm[1]} - ${tm[2]}` : '';
      where = sel.replace(/^\[data-tid="|"\]$/g, '');
      break;
    }
    return {
      title, date, scheduled,
      found: { titleElement: !!titleEl, titleFrom: titleEl && titleEl.length <= 200 ? 'page header' : tabTitle ? 'tab title' : 'nowhere', dateFrom: where || 'nowhere' }
    };
  };

  window.addEventListener('message', (e) => {
    if (e.data?.proto !== PROTO || e.data.kind !== 'ask-meeting') return;
    if (![...document.querySelectorAll('iframe')].some((f) => f.contentWindow === e.source)) return;   // only frames on this page
    e.source.postMessage({ proto: PROTO, kind: 'meeting', ...read() }, e.origin && e.origin !== 'null' ? e.origin : '*');
  });
})();
