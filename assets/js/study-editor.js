(() => {
  'use strict';
  const script = document.currentScript;
  const sourcePath = script?.dataset.source;
  const root = document.querySelector('article .content') || document.querySelector('article .post-content');
  if (!sourcePath || !root || !sourcePath.startsWith('_posts/')) return;

  const REPO = 'ianchen0316/ianchen0316.github.io';
  const BRANCH = 'main';
  const path = sourcePath.split('/').map(encodeURIComponent).join('/');
  const api = 'https://api.github.com/repos/' + REPO + '/contents/' + path + '?ref=' + BRANCH;
  const editUrl = 'https://github.com/' + REPO + '/edit/' + BRANCH + '/' + path;
  const key = 'ian-study-editor-v1:' + sourcePath;
  const colors = ['yellow', 'green', 'blue', 'pink'];
  const hasHighlights = !!(window.CSS?.highlights && window.Highlight);
  const blockSelector = 'p, li, td, th, dt, dd, h2, h3, h4, h5, h6, blockquote';
  let storageError = false;
  function read(suffix, fallback) {
    try { return JSON.parse(localStorage.getItem(key + suffix)) ?? fallback; }
    catch { storageError = true; return fallback; }
  }
  function write(suffix, data) {
    try {
      if (data === null) localStorage.removeItem(key + suffix);
      else localStorage.setItem(key + suffix, JSON.stringify(data));
      return true;
    } catch { storageError = true; return false; }
  }

  let notes = read(':notes', []);
  if (!Array.isArray(notes)) notes = [];
  notes = notes.filter(n => n && colors.includes(n.color) && typeof n.quote === 'string');
  let draft = read(':draft', null);
  if (draft && (typeof draft.body !== 'string' || typeof draft.front !== 'string' || typeof draft.sha !== 'string')) draft = null;
  let enabled = read(':enabled', false) === true;
  let activeSelection = null;
  let current = null; // Remote document: SHA and exact front matter/body.
  let loading = null;
  let selectedTab = '';
  let past = [], future = [];
  let readySource = null;
  let publisherFrame = null, publisherReady = false, publisherRevision = 0;
  let latestSnapshot = null, inFlightSnapshot = null, publisherNotice = null, blockedSha = null;
  const sentSnapshots = new Map();

  function el(tag, className, value) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (value !== undefined) n.textContent = value;
    return n;
  }
  function btn(label, action, className) {
    const b = el('button', className, label);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }
  function swatch(color, action, label) {
    const b = btn('', action, 'ian-swatch');
    b.dataset.color = color;
    b.setAttribute('aria-label', label || ('Highlight ' + color));
    b.title = label || ('Highlight ' + color);
    return b;
  }
  function saveNotes() { write(':notes', notes); updateBar(); renderHighlights(); }
  function updateBar() {
    mode.textContent = enabled ? 'Highlighter on' : 'Highlighter';
    mode.setAttribute('aria-pressed', String(enabled));
    listButton.textContent = 'Highlights (' + notes.length + ')';
    hint.textContent = storageError ? 'Browser storage unavailable — export drafts before leaving.' :
      enabled ? 'Select article text to highlight or edit.' : (draft ? 'Local draft saved' : 'Private study tools');
  }

  const bar = el('div', 'ian-tools');
  bar.setAttribute('aria-label', 'Study tools');
  const mode = btn('Highlighter', () => {
    enabled = !enabled;
    write(':enabled', enabled);
    updateBar();
    if (!enabled) hideSelection(); else positionSelection();
  });
  const listButton = btn('Highlights', () => showNotes());
  const editButton = btn('Edit Markdown', () => showEditor());
  const hint = el('span', 'ian-hint');
  bar.append(mode, listButton, editButton, hint);
  root.before(bar);

  const floating = el('div', 'ian-selection');
  floating.setAttribute('aria-label', 'Selected text actions');
  floating.hidden = true;
  colors.forEach(c => floating.append(swatch(c, () => addHighlight(c, false))));
  floating.append(btn('Note', () => addHighlight('yellow', true)), btn('Edit text', () => {
    const a = activeSelection;
    hideSelection();
    if (a) showEditor(a.quote);
  }));
  // Keep the selected range when clicking the mouse toolbar.
  floating.addEventListener('mousedown', e => e.preventDefault());
  document.body.append(floating);

  const panel = el('aside', 'ian-panel');
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Study editor');
  panel.hidden = true;
  const header = el('div', 'ian-panel-header');
  const title = el('strong', '', 'Study editor');
  const closeButton = btn('Close', () => closePanel());
  header.append(title, closeButton);
  const body = el('div', 'ian-panel-body');
  const publisherBox = el('div', 'ian-publisher-box');
  publisherBox.hidden = true;
  const setup = el('a', 'ian-publisher-setup', 'Create fine-grained token ↗');
  setup.href = 'https://github.com/settings/personal-access-tokens/new'; setup.target = '_blank'; setup.rel = 'noopener noreferrer';
  const setupInfo = el('span', 'ian-hint', 'Select only this website repository; Contents: Read and write.');
  const setupRow = el('div', 'ian-publisher-setup-row');
  setupRow.append(setup, setupInfo);
  publisherBox.append(setupRow);
  panel.append(header, body, publisherBox);
  document.body.append(panel);
  function openPanel(name) {
    hideSelection();
    panel.hidden = false;
    title.textContent = name;
    body.replaceChildren();
    publisherBox.hidden = true; publisherNotice = null;
    return body;
  }
  function closePanel() {
    panel.hidden = true;
    selectedTab = '';
    publisherNotice = null;
    editButton.focus();
  }
  // The publisher is sandboxed without allow-same-origin. Its token is never
  // passed to this page; messages contain only the draft and publication result.
  function ensurePublisher() {
    publisherBox.hidden = false;
    if (publisherFrame) { syncPublisher(); return; }
    publisherFrame = el('iframe', 'ian-publisher-frame');
    publisherFrame.title = 'Secure GitHub publisher';
    publisherFrame.setAttribute('sandbox', 'allow-scripts');
    publisherFrame.setAttribute('referrerpolicy', 'no-referrer');
    publisherFrame.src = new URL('../study-publisher.html?v=1', script.src).href;
    publisherBox.append(publisherFrame);
  }
  function syncPublisher() {
    if (!publisherFrame || !publisherReady || selectedTab !== 'editor') return;
    const eligible = draft && draft.sha !== blockedSha && (!current || draft.sha === current.sha);
    // Snapshot by revision; never discard edits made while a request is running.
    const snapshot = eligible ? { ...draft, revision: ++publisherRevision } : null;
    latestSnapshot = snapshot;
    if (snapshot) {
      sentSnapshots.set(snapshot.revision, snapshot);
      if (sentSnapshots.size > 100) sentSnapshots.delete(sentSnapshots.keys().next().value);
    }
    publisherFrame.contentWindow.postMessage({
      type: 'ian-publisher-draft',
      draft: snapshot ? { revision: snapshot.revision, path: sourcePath,
        sha: snapshot.sha, source: snapshot.front + snapshot.body } : null
    }, '*'); // The sandbox has an opaque origin. No credential is sent.
  }
  window.addEventListener('message', event => {
    if (!publisherFrame || event.source !== publisherFrame.contentWindow || event.origin !== 'null') return;
    const m = event.data;
    if (!m || typeof m.type !== 'string') return;
    if (m.type === 'ian-publisher-ready') {
      publisherReady = true; syncPublisher(); return;
    }
    if (m.type === 'ian-publisher-size') {
      if (typeof m.height === 'number' && Number.isFinite(m.height)) publisherFrame.style.height = Math.max(115, Math.min(265, m.height + 2)) + 'px';
      return;
    }
    if (m.type === 'ian-publisher-start') {
      inFlightSnapshot = sentSnapshots.get(m.revision) || null; return;
    }
    const sent = inFlightSnapshot?.revision === m.revision ? inFlightSnapshot : sentSnapshots.get(m.revision);
    if (!sent) return;
    if (m.type === 'ian-publisher-success' && /^[a-f0-9]{40}$/i.test(m.sha || '')) {
      current = { sha: m.sha, front: sent.front, body: sent.body };
      if (draft?.sha === sent.sha) {
        if (draft.front + draft.body === sent.front + sent.body) draft = null;
        else draft = { ...draft, sha: m.sha }; // Edits during publication remain local.
        write(':draft', draft);
      }
      updateBar();
      publisherNotice?.(draft ? 'Published previous revision. Newer edits remain in your local draft.' :
        'Published to GitHub. GitHub Pages deployment will run automatically.', false, m.commit);
      syncPublisher();
    } else if (m.type === 'ian-publisher-conflict') {
      blockedSha = sent.sha;
      publisherNotice?.('Publish blocked: GitHub rejected the update or the remote revision changed. Your draft remains local. Export and reconcile with the latest source.', true);
    } else if (m.type === 'ian-publisher-failure') {
      publisherNotice?.('Publishing did not complete. Your draft is retained; check the publisher panel for details.', true);
    } else if (m.type === 'ian-publisher-finished') {
      inFlightSnapshot = null;
      syncPublisher();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { hideSelection(); if (!panel.hidden) closePanel(); }
  });

  function textBlocks() { return [...root.querySelectorAll(blockSelector)]; }
  function containingBlock(node) { return (node.nodeType === 1 ? node : node.parentElement)?.closest(blockSelector); }
  function excluded(node) {
    const element = node.nodeType === 1 ? node : node.parentElement;
    return !!element?.closest('pre, .mermaid, mjx-container, math, svg, button, script, style, .highlight');
  }
  function prefixLength(block, node, offset) {
    const r = document.createRange();
    r.selectNodeContents(block);
    r.setEnd(node, offset);
    return r.toString().length;
  }
  function anchorSelection() {
    const s = window.getSelection();
    if (!s || s.isCollapsed || s.rangeCount !== 1) return null;
    const r = s.getRangeAt(0);
    if (!root.contains(r.startContainer) || !root.contains(r.endContainer) || excluded(r.startContainer) || excluded(r.endContainer)) return null;
    const block = containingBlock(r.startContainer);
    if (!block || block !== containingBlock(r.endContainer)) return null;
    const all = block.textContent;
    const start = prefixLength(block, r.startContainer, r.startOffset);
    const end = prefixLength(block, r.endContainer, r.endOffset);
    const quote = all.slice(start, end);
    if (!quote.trim() || quote.length > 4000) return null;
    return { quote, index: textBlocks().indexOf(block), start,
      prefix: all.slice(Math.max(0, start - 48), start),
      suffix: all.slice(end, end + 48), rect: r.getBoundingClientRect() };
  }
  function hideSelection() { floating.hidden = true; activeSelection = null; }
  function positionSelection() {
    if (!enabled || !panel.hidden) return;
    const a = anchorSelection();
    if (!a) { hideSelection(); return; }
    activeSelection = a;
    floating.hidden = false;
    const width = floating.offsetWidth, height = floating.offsetHeight;
    floating.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, a.rect.left + (a.rect.width - width) / 2)) + 'px';
    floating.style.top = Math.max(8, Math.min(window.innerHeight - height - 8, a.rect.top > height + 8 ? a.rect.top - height - 8 : a.rect.bottom + 8)) + 'px';
  }
  let selectionTimer;
  document.addEventListener('selectionchange', () => {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(positionSelection, 100);
  });
  window.addEventListener('scroll', () => { if (!floating.hidden) positionSelection(); }, { passive: true });
  window.addEventListener('resize', () => { if (!floating.hidden) positionSelection(); });
  function addHighlight(color, openNote) {
    if (!activeSelection) return;
    const { rect, ...a } = activeSelection;
    const existing = notes.find(n => n.index === a.index && n.start === a.start && n.quote === a.quote);
    const item = existing || { ...a, id: globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random(), note: '' };
    item.color = color;
    if (!existing) notes.push(item);
    hideSelection();
    window.getSelection()?.removeAllRanges();
    saveNotes();
    if (openNote) showNotes(item.id);
  }
  function positions(text, quote) {
    const out = [];
    if (!quote) return out;
    for (let at = text.indexOf(quote); at >= 0; at = text.indexOf(quote, at + 1)) out.push(at);
    return out;
  }
  function resolve(n) {
    const blocks = textBlocks();
    // Fast path on unchanged text, with context verification to disambiguate repeated quotes.
    const initial = blocks[n.index];
    function score(block, start) {
      const t = block.textContent;
      return Number(!!n.prefix && t.slice(Math.max(0, start - n.prefix.length), start) === n.prefix) +
        Number(!!n.suffix && t.slice(start + n.quote.length, start + n.quote.length + n.suffix.length) === n.suffix);
    }
    if (initial && initial.textContent.slice(n.start, n.start + n.quote.length) === n.quote &&
        (score(initial, n.start) > 0 || (!n.prefix && !n.suffix && initial.textContent === n.quote))) return { block: initial, start: n.start };
    const matches = [];
    blocks.forEach(block => {
      // Nested block containers can duplicate the same text, so skip those with nested candidate blocks.
      if (block.querySelector(blockSelector)) return;
      for (const start of positions(block.textContent, n.quote)) matches.push({ block, start, score: score(block, start) });
    });
    matches.sort((a, b) => b.score - a.score);
    if (matches.length === 1 || (matches.length > 1 && matches[0].score > matches[1].score)) return matches[0];
    return null;
  }
  function rangeFor(n, anchor) {
    const { block, start } = anchor;
    const end = start + n.quote.length;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let node, offset = 0, first, last;
    while ((node = walker.nextNode())) {
      const next = offset + node.length;
      if (!first && start < next) first = [node, start - offset];
      if (first && end <= next) { last = [node, end - offset]; break; }
      offset = next;
    }
    if (!first || !last) return null;
    const r = document.createRange();
    r.setStart(...first); r.setEnd(...last);
    return r;
  }
  function renderHighlights() {
    if (!hasHighlights) return;
    colors.forEach(c => CSS.highlights.set('ian-' + c, new Highlight()));
    notes.forEach(n => {
      const a = resolve(n), r = a && rangeFor(n, a);
      if (r) CSS.highlights.get('ian-' + n.color).add(r);
    });
  }
  function showNotes(focusId) {
    selectedTab = 'notes';
    openPanel('Highlights & notes');
    body.append(el('p', 'ian-hint', 'Private to this browser. To publish a highlight, select “Stage in Markdown” and review the resulting draft.'));
    if (!hasHighlights) body.append(el('p', 'ian-status', 'This browser does not support painted text highlights. Your saved quotes and notes are still available here.'));
    if (!notes.length) body.append(el('p', '', 'No highlights yet. Turn on Highlighter, select text in the article, then choose a color.'));
    notes.forEach(n => {
      const item = el('section', 'ian-note-item');
      const quote = el('div', 'ian-note-quote');
      const dot = el('span', 'ian-dot'); dot.dataset.color = n.color;
      quote.append(dot, el('blockquote', '', n.quote));
      const note = el('textarea');
      note.value = n.note || ''; note.placeholder = 'Add a private annotation…';
      note.setAttribute('aria-label', 'Annotation for ' + n.quote.slice(0, 60));
      note.addEventListener('input', () => { n.note = note.value; write(':notes', notes); updateBar(); });
      const actions = el('div', 'ian-actions');
      const a = resolve(n);
      if (!a) item.append(el('span', 'ian-hint', 'Original passage no longer matches uniquely.'));
      const jump = btn('Find passage', () => {
        const target = resolve(n);
        if (target) { closePanel(); target.block.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      });
      jump.disabled = !a;
      actions.append(jump, btn('Stage in Markdown', () => showEditor(n.quote, n.color)), btn('Remove', () => {
        notes = notes.filter(x => x.id !== n.id); saveNotes(); showNotes();
      }));
      colors.forEach(c => actions.append(swatch(c, () => { n.color = c; saveNotes(); showNotes(); }, 'Change to ' + c)));
      item.append(quote, note, actions);
      body.append(item);
      if (focusId === n.id) requestAnimationFrame(() => note.focus());
    });
    if (notes.length) body.append(btn('Export private notes (JSON)', () => download(JSON.stringify(notes, null, 2), 'highlights.json', 'application/json')));
  }

  function splitSource(source) {
    const m = source.match(/^(?:\uFEFF)?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/);
    if (!m) throw new Error('The Markdown file is missing valid YAML front matter.');
    return { front: m[0], body: source.slice(m[0].length) };
  }
  async function fetchSource() {
    const r = await fetch(api, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', credentials: 'omit' });
    if (!r.ok) throw new Error('GitHub source request failed (HTTP ' + r.status + '). Retry later.');
    const file = await r.json();
    if (file.encoding !== 'base64' || typeof file.content !== 'string' || !file.sha) throw new Error('Unexpected GitHub source response.');
    const raw = new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g, '')), c => c.charCodeAt(0)));
    return { sha: file.sha, ...splitSource(raw) };
  }
  async function loadSource() {
    if (!loading) loading = fetchSource().then(remote => {
      current = remote;
      if (draft && draft.sha === remote.sha) blockedSha = null;
      if (draft && draft.front + draft.body === remote.front + remote.body) {
        draft = null; write(':draft', null);
      }
      return remote;
    }).finally(() => { loading = null; });
    return loading;
  }
  function fullSource() { return (draft || current) ? (draft || current).front + (draft || current).body : ''; }
  function saveDraft(value) {
    const baseline = draft || current;
    if (!baseline) return;
    draft = { sha: baseline.sha, front: baseline.front, body: value };
    if (current && draft.sha === current.sha && draft.front + draft.body === current.front + current.body) {
      draft = null;
    }
    write(':draft', draft);
    readySource = null; updateBar();
  }
  function download(value, name, type) {
    const file = new Blob([value], { type });
    const url = URL.createObjectURL(file);
    const a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function copy(value) {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable; download the Markdown instead.');
    await navigator.clipboard.writeText(value);
  }
  async function showEditor(quote, stageColor) {
    selectedTab = 'editor';
    openPanel('Markdown editor');
    const intro = el('p', 'ian-hint', 'Edit the Markdown body; YAML metadata is preserved. Your changes are saved locally until you commit them on GitHub.');
    const status = el('div', 'ian-status', 'Loading current Markdown from GitHub…');
    status.setAttribute('role', 'status');
    body.append(intro, status);
    function message(text, error = false) { status.textContent = text; status.dataset.error = String(error); }
    try { await loadSource(); }
    catch (err) {
      if (selectedTab !== 'editor' || !status.isConnected) return;
      if (!draft && !current) {
        message(err.message, true);
        body.append(btn('Retry', () => showEditor(quote, stageColor)));
        return;
      }
      message('Remote source unavailable. You can edit/export your cached draft, but publishing requires a fresh GitHub check.', true);
    }
    if (selectedTab !== 'editor' || !status.isConnected) return;
    const editor = el('textarea', 'ian-source');
    editor.spellcheck = false;
    editor.setAttribute('aria-label', 'Markdown source');
    editor.value = (draft || current).body;
    let last = editor.value;
    past = []; future = []; readySource = null;
    const actions = el('div', 'ian-actions');
    const publish = btn('Manual publish: check & copy', prepare);
    const github = el('a', 'ian-button', 'Open GitHub editor');
    github.href = editUrl; github.target = '_blank'; github.rel = 'noopener noreferrer'; github.hidden = true;
    const undo = btn('Undo', () => history(-1));
    const redo = btn('Redo', () => history(1));
    function refresh() {
      undo.disabled = !past.length; redo.disabled = !future.length;
      github.hidden = !readySource || readySource !== fullSource();
      if (draft && current && draft.sha !== current.sha) message('The GitHub file changed after this draft was started. Export your draft, then merge into the latest version manually. Publishing is blocked until the conflict is resolved.', true);
      else if (storageError) message('Local storage unavailable. Download a backup before closing.', true);
      else message(draft ? 'Draft saved locally. Not published.' : 'No unpublished changes.');
      syncPublisher();
    }
    function changed(record = true) {
      if (editor.value === last) return;
      if (record) { past.push(last); if (past.length > 100) past.shift(); future = []; }
      last = editor.value; saveDraft(last); refresh();
    }
    editor.addEventListener('input', () => changed());
    function history(direction) {
      const from = direction < 0 ? past : future, to = direction < 0 ? future : past;
      if (!from.length) return;
      to.push(last); editor.value = from.pop(); changed(false); editor.focus();
    }
    function format(open, close) {
      const start = editor.selectionStart, end = editor.selectionEnd;
      const value = editor.value.slice(start, end);
      editor.setRangeText(open + value + close, start, end, 'select'); changed(); editor.focus();
      editor.setSelectionRange(start + open.length, start + open.length + value.length);
    }
    actions.append(undo, redo, btn('Bold', () => format('**', '**')), btn('Italic', () => format('*', '*')), btn('Underline', () => format('<u>', '</u>')));
    colors.forEach(c => actions.append(swatch(c, () => format('<mark class="ian-published-' + c + '">', '</mark>'), 'Publish highlight ' + c)));
    const footer = el('div', 'ian-actions');
    footer.append(btn('Download .md', () => download(fullSource(), sourcePath.split('/').pop(), 'text/markdown;charset=utf-8')),
      btn('Copy .md', async () => {
        try { await copy(fullSource()); message('Full Markdown copied, including YAML metadata.'); }
        catch (err) { message(err.message, true); }
      }), btn('Discard draft / reload', async () => {
        if (draft && !confirm('Discard your local Markdown draft? Private highlights and notes will remain.')) return;
        try { current = await fetchSource(); draft = null; write(':draft', null); updateBar(); showEditor(); }
        catch (err) { message('Could not reload: ' + err.message, true); }
      }));
    const publishing = el('div', 'ian-actions');
    publishing.append(publish, github);
    const commitLink = el('a', 'ian-button', 'View published commit');
    commitLink.hidden = true; commitLink.target = '_blank'; commitLink.rel = 'noopener noreferrer';
    publishing.append(commitLink);
    body.append(actions, editor, footer, el('hr', 'ian-divider'), publishing,
      el('p', 'ian-hint', 'Direct publishing is below. Manual publishing remains available as a fallback.'));
    publisherNotice = (text, error, commit) => {
      if (!status.isConnected) return;
      if (commit && /^[a-f0-9]{40}$/i.test(commit)) {
        commitLink.href = 'https://github.com/' + REPO + '/commit/' + commit; commitLink.hidden = false;
      }
      refresh(); message(text, error);
    };
    ensurePublisher();
    async function prepare() {
      publish.disabled = true; readySource = null; github.hidden = true;
      try {
        const remote = await fetchSource();
        if (!status.isConnected) return;
        const base = draft || current;
        if (remote.sha !== base.sha) {
          current = remote;
          if (fullSource() === remote.front + remote.body) {
            draft = null; write(':draft', null); updateBar(); message('This draft already matches GitHub.'); return;
          }
          message('GitHub has a newer version. Publishing blocked to prevent overwriting it. Download your draft and merge changes manually.', true);
          return;
        }
        if (!draft) { message('No changes to publish.'); return; }
        const source = fullSource();
        await copy(source);
        if (source !== fullSource()) { message('Draft changed while copying. Check and copy again.', true); return; }
        readySource = source; github.hidden = false;
        message('Copied and checked against GitHub. Open the GitHub editor, replace the entire file with your clipboard, review the diff, and commit. If GitHub shows a newer revision, reconcile the changes first.');
      } catch (err) { message(err.message + ' You can still download the draft.', true); }
      finally { publish.disabled = false; }
    }
    refresh();
    if (quote) {
      const hits = positions(editor.value, quote);
      if (hits.length === 1) {
        const at = hits[0]; editor.focus(); editor.setSelectionRange(at, at + quote.length);
        if (stageColor) {
          format('<mark class="ian-published-' + stageColor + '">', '</mark>');
          message('Highlight staged in your local Markdown draft. Review its location before committing.');
        } else message('Selected passage located in Markdown. Edit it directly.');
      } else {
        message('Rendered passage does not match a unique plain-text occurrence in Markdown. Use the editor to locate and revise it manually.', true);
      }
    }
  }
  updateBar();
  renderHighlights();
})();
