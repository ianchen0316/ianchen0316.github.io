(() => {
  const library = document.getElementById('study-library');
  if (!library) return;
  const search = document.getElementById('study-search');
  const domain = document.getElementById('study-domain');
  const type = document.getElementById('study-type');
  const count = document.getElementById('study-count');
  const empty = document.getElementById('study-empty');
  const notes = Array.from(library.querySelectorAll('[data-study-note]'));
  const groups = Array.from(library.querySelectorAll('[data-study-group]'));
  const requested = new URLSearchParams(window.location.search).get('domain');
  if (requested && Array.from(domain.options).some(option => option.value === requested)) domain.value = requested;
  const filter = () => {
    const terms = search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    let visible = 0;
    notes.forEach(note => {
      const corpus = (note.textContent + ' ' + note.dataset.domain).toLocaleLowerCase();
      const show = terms.every(term => corpus.includes(term))
        && (!domain.value || note.dataset.domain === domain.value)
        && (!type.value || note.dataset.type === type.value);
      note.hidden = !show;
      if (show) visible++;
    });
    groups.forEach(group => {
      group.hidden = !group.querySelector('[data-study-note]:not([hidden])');
    });
    count.textContent = visible + (visible === 1 ? ' note' : ' notes') + ' · ' + notes.length + ' total';
    empty.hidden = visible !== 0;
  };
  search.addEventListener('input', filter);
  domain.addEventListener('change', filter);
  type.addEventListener('change', filter);
  library.querySelector('.hub-filters').hidden = false;
  filter();
})();
