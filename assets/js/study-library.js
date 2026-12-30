(() => {
  'use strict';
  const library = document.getElementById('study-library');
  if (!library) return;
  const search = document.getElementById('study-search');
  const domain = document.getElementById('study-domain');
  const type = document.getElementById('study-type');
  const count = document.getElementById('study-count');
  const empty = document.getElementById('study-empty');
  const groupElements = [...library.querySelectorAll('[data-study-group]')];
  const records = [...library.querySelectorAll('[data-study-note]')].map((node, index) => ({
    node, index, url: node.dataset.url, title: node.querySelector('h3')?.textContent || '',
    description: node.querySelector('p')?.textContent || '', tags: node.querySelector('.hub-tags')?.textContent || '',
    domain: node.dataset.domain, type: node.dataset.type, body: ''
  }));
  const groups = groupElements.map(node => ({ node, list: node.querySelector('.hub-list'),
    records: records.filter(r => node.contains(r.node)) }));
  let indexState = 'loading';
  const requested = new URLSearchParams(window.location.search);
  for (const [input, key] of [[domain, 'domain'], [type, 'type']]) {
    const value = requested.get(key);
    if (value && [...input.options].some(option => option.value === value)) input.value = value;
  }
  search.value = requested.get('q') || '';
  const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase();
  const termsOf = query => [...new Set(normalize(query).trim().split(/\s+/u).filter(Boolean))];
  function rank(record, terms) {
    const fields = [
      [normalize(record.title), 12], [normalize(record.tags), 7],
      [normalize(record.description), 4], [normalize(record.domain + ' ' + record.type), 3],
      [normalize(record.body), 1]
    ];
    let score = 0;
    for (const term of terms) {
      let termScore = 0;
      for (const [text, weight] of fields) if (text.includes(term)) termScore += weight;
      if (!termScore) return -1;
      score += termScore;
    }
    return score;
  }
  function passage(body, terms) {
    if (!body || !terms.length) return '';
    const text = normalize(body);
    const hits = terms.map(term => text.indexOf(term)).filter(index => index >= 0);
    if (!hits.length) return '';
    const first = Math.min(...hits), start = Math.max(0, first - 48);
    const end = Math.min(body.length, first + 135);
    return (start ? '…' : '') + body.slice(start, end).trim() + (end < body.length ? '…' : '');
  }
  function filter() {
    const terms = termsOf(search.value);
    let visible = 0;
    for (const record of records) {
      const withinFilters = (!domain.value || domain.value === record.domain) && (!type.value || type.value === record.type);
      record.score = rank(record, terms);
      const show = withinFilters && record.score >= 0;
      record.node.hidden = !show;
      if (show) visible++;
      let snippet = record.node.querySelector('.hub-search-snippet');
      if (snippet) snippet.remove();
      const text = show && terms.length ? passage(record.body, terms) : '';
      if (text) {
        snippet = document.createElement('p');
        snippet.className = 'hub-search-snippet';
        snippet.textContent = text;
        record.node.append(snippet);
      }
    }
    for (const group of groups) {
      const sorted = [...group.records].sort((a, b) => terms.length ? b.score - a.score || a.index - b.index : a.index - b.index);
      for (const record of sorted) group.list.append(record.node);
      group.node.hidden = !group.records.some(r => !r.node.hidden);
    }
    count.textContent = visible + (visible === 1 ? ' note' : ' notes') + ' · ' + records.length + ' total' +
      (terms.length && indexState === 'loading' ? ' · loading full-text index…' :
       terms.length && indexState === 'error' ? ' · title and metadata search only' : '');
    empty.hidden = visible !== 0 || (terms.length > 0 && indexState === 'loading');
  }
  function updateQuery() {
    const url = new URL(location.href);
    for (const [key, value] of [['q', search.value.trim()], ['domain', domain.value], ['type', type.value]]) {
      if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
    }
    history.replaceState(null, '', url);
    filter();
  }
  search.addEventListener('input', updateQuery);
  domain.addEventListener('change', updateQuery);
  type.addEventListener('change', updateQuery);
  library.querySelector('.hub-filters').hidden = false;
  filter();
  fetch(library.dataset.indexUrl, { credentials: 'same-origin' })
    .then(response => { if (!response.ok) throw new Error('Index unavailable'); return response.json(); })
    .then(index => {
      if (!Array.isArray(index)) throw new Error('Invalid index');
      const items = new Map(index.map(item => [item.url, item]));
      for (const record of records) {
        const item = items.get(record.url);
        if (!item) continue;
        record.body = typeof item.body === 'string' ? item.body : '';
        if (Array.isArray(item.tags)) record.tags = item.tags.join(' ');
      }
      indexState = 'ready';
      filter();
    })
    .catch(() => { indexState = 'error'; filter(); });
})();
