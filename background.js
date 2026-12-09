// Saves files for the content script and reports back what really happened.
// Done here because a sandboxed frame (the recap player) can block its own downloads.
const finished = (id) => new Promise((resolve) => {
  let over = false;
  const done = async () => {
    if (over) return; over = true;
    chrome.downloads.onChanged.removeListener(on);
    clearTimeout(timer);
    resolve((await chrome.downloads.search({ id }))[0] || null);
  };
  const on = (d) => { if (d.id === id && d.state && d.state.current !== 'in_progress') done(); };
  chrome.downloads.onChanged.addListener(on);
  const timer = setTimeout(done, 15000);
  chrome.downloads.search({ id }).then(([it]) => { if (it && it.state !== 'in_progress') done(); });   // already finished
});

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!sender.tab) return;
  if (m?.type === 'download' && String(m.url).startsWith('data:')) {
    const name = String(m.name || 'transcript.txt').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').trim().slice(0, 150) || 'transcript.txt';
    chrome.downloads.download({ url: m.url, filename: name, saveAs: !!m.saveAs, conflictAction: 'uniquify' })
      .then(finished)
      .then((item) => reply(item?.state === 'complete'
        ? { ok: true, id: item.id, path: item.filename, bytes: item.fileSize || item.totalBytes || 0 }
        : { error: item ? `The download ${item.state}${item.error ? `: ${item.error}` : ''}` : 'The download did not finish' }))
      .catch((e) => reply(/cancel/i.test(e.message) ? { cancelled: true } : { error: e.message }));
    return true;
  }
});
