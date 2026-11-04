document.addEventListener('DOMContentLoaded', () => {
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  /* Searchable, progressively enhanced native selects across Jane Cosmetics.
     The real <select> remains in the DOM for Django forms and existing JS. */
  const customSelects = [];
  const SELECT_BATCH_SIZE = 80;
  let selectSequence = 0;

  const normalizeSelectText = value => String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();

  function closeSelects(except = null) {
    customSelects.forEach(state => {
      if (state === except || !state.wrap.classList.contains('open')) return;
      state.wrap.classList.remove('open', 'mfp-drop-up');
      state.button.setAttribute('aria-expanded', 'false');
      state.search.value = '';
    });
  }

  function enhanceSelect(select) {
    if (select.dataset.mfpEnhanced === '1' || select.multiple || select.closest('template') ||
        select.hasAttribute('data-native-select') || select.hidden) return;

    select.dataset.mfpEnhanced = '1';
    select.classList.add('mfp-native-select');

    const wrap = document.createElement('div');
    wrap.className = 'mfp-select';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mfp-select-button';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');

    const menu = document.createElement('div');
    menu.className = 'mfp-select-menu';
    const searchWrap = document.createElement('div');
    searchWrap.className = 'mfp-select-search-wrap';
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'mfp-select-search';
    search.placeholder = select.dataset.searchPlaceholder || 'Search here...';
    search.autocomplete = 'off';
    search.spellcheck = false;
    search.setAttribute('aria-label', 'Search dropdown options');
    searchWrap.appendChild(search);

    const results = document.createElement('div');
    results.className = 'mfp-select-results';
    const listId = `mfp-select-results-${++selectSequence}`;
    results.id = listId;
    results.setAttribute('role', 'listbox');
    button.setAttribute('aria-controls', listId);

    const footer = document.createElement('div');
    footer.className = 'mfp-select-footer';
    footer.setAttribute('aria-live', 'polite');
    menu.append(searchWrap, results, footer);
    wrap.append(button, menu);
    select.insertAdjacentElement('afterend', wrap);

    const state = { select, wrap, button, search, results, footer };
    customSelects.push(state);
    let filtered = [];
    let visibleCount = 0;
    let highlightedIndex = -1;

    function updateButton() {
      const selected = select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
      button.textContent = selected ? selected.textContent.trim() : 'Select an option';
      button.disabled = select.disabled;
      button.classList.toggle('is-placeholder', !selected || selected.value === '');
      if (select.disabled) closeSelects();
    }

    function highlight(index) {
      const options = [...results.querySelectorAll('.mfp-select-option:not(:disabled)')];
      if (!options.length) return;
      highlightedIndex = (index + options.length) % options.length;
      options.forEach((option, i) => option.classList.toggle('is-highlighted', i === highlightedIndex));
      options[highlightedIndex].scrollIntoView({block: 'nearest'});
    }

    function choose(index) {
      const option = select.options[index];
      if (!option || option.disabled || option.parentElement?.disabled) return;
      select.selectedIndex = index;
      select.dispatchEvent(new Event('input', {bubbles: true}));
      select.dispatchEvent(new Event('change', {bubbles: true}));
      updateButton();
      closeSelects();
      button.focus();
    }

    function appendNextBatch() {
      const next = filtered.slice(visibleCount, visibleCount + SELECT_BATCH_SIZE);
      const frag = document.createDocumentFragment();
      next.forEach(({option, index}) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'mfp-select-option';
        item.textContent = option.textContent.trim();
        item.disabled = option.disabled || Boolean(option.parentElement?.disabled);
        item.classList.toggle('active', option.selected);
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', option.selected ? 'true' : 'false');
        item.addEventListener('click', e => {
          e.stopPropagation();
          choose(index);
        });
        frag.appendChild(item);
      });
      results.appendChild(frag);
      visibleCount += next.length;
      footer.textContent = filtered.length
        ? `Showing ${visibleCount} of ${filtered.length} options${visibleCount < filtered.length ? ' · scroll for more' : ''}`
        : 'No matching options';
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'mfp-select-empty';
        empty.textContent = 'No results. Try another name.';
        results.appendChild(empty);
      }
    }

    function filterOptions() {
      const query = normalizeSelectText(search.value);
      filtered = [...select.options].map((option, index) => ({option, index}))
        .filter(({option}) => !option.hidden && (
          !query || normalizeSelectText(`${option.label} ${option.textContent}`).includes(query)
        ));
      visibleCount = 0;
      highlightedIndex = -1;
      results.replaceChildren();
      results.scrollTop = 0;
      appendNextBatch();
    }

    function openSelect() {
      if (select.disabled) return;
      closeSelects(state);
      updateButton();
      search.value = '';
      wrap.classList.add('open');
      button.setAttribute('aria-expanded', 'true');
      const rect = button.getBoundingClientRect();
      wrap.classList.toggle('mfp-drop-up', window.innerHeight - rect.bottom < 285 && rect.top > 285);
      filterOptions();
      requestAnimationFrame(() => search.focus());
    }

    button.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      if (wrap.classList.contains('open')) closeSelects();
      else openSelect();
    });
    button.addEventListener('keydown', e => {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        openSelect();
      }
    });
    search.addEventListener('input', filterOptions);
    search.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const enabled = results.querySelectorAll('.mfp-select-option:not(:disabled)');
        if (enabled.length) highlight(highlightedIndex + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const enabled = results.querySelectorAll('.mfp-select-option:not(:disabled)');
        const chosen = enabled[highlightedIndex >= 0 ? highlightedIndex : 0];
        chosen?.click();
      }
    });
    results.addEventListener('scroll', () => {
      if (visibleCount < filtered.length &&
          results.scrollTop + results.clientHeight >= results.scrollHeight - 50) appendNextBatch();
    });
    select.addEventListener('change', () => {
      updateButton();
      if (wrap.classList.contains('open')) filterOptions();
    });
    select.addEventListener('invalid', () => {
      button.setAttribute('aria-invalid', 'true');
      button.focus();
    });
    select.addEventListener('change', () => button.removeAttribute('aria-invalid'));
    select.form?.addEventListener('reset', () => requestAnimationFrame(updateButton));
    new MutationObserver(() => {
      updateButton();
      if (wrap.classList.contains('open')) filterOptions();
    }).observe(select, {childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['disabled', 'selected', 'label', 'value']});
    updateButton();
  }

  $$('select').forEach(enhanceSelect);
  // Also handle fields inserted after load (for example, modal or AJAX forms).
  new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType !== 1) return;
      if (node.matches?.('select')) enhanceSelect(node);
      node.querySelectorAll?.('select').forEach(enhanceSelect);
    }));
  }).observe(document.body, {childList: true, subtree: true});

  document.addEventListener('pointerdown', e => {
    if (!customSelects.some(state => state.wrap.classList.contains('open') && state.wrap.contains(e.target))) closeSelects();
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const opened = customSelects.find(state => state.wrap.classList.contains('open'));
    if (!opened) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closeSelects();
    opened.button.focus();
  }, true);

});
