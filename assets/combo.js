/* Turns a <select> into a type-to-filter box. The <select> stays the source of truth, so page code keeps
   reading select.value and listening for "change". Call FTCCombo.sync() after setting a value in code. */
(function (root) {
  const all = [];
  function enhance(select, placeholder) {
    const box = document.createElement('div'), input = document.createElement('input'), list = document.createElement('ul');
    box.className = 'combo'; input.id = select.id + '-q'; list.id = select.id + '-list';
    input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.placeholder = placeholder || 'Type to search';
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', list.id);
    list.setAttribute('role', 'listbox'); list.hidden = true;
    const label = document.querySelector(`label[for="${select.id}"]`); if (label) label.htmlFor = input.id;
    select.after(box); box.append(input, list); select.hidden = true;
    let shown = [], active = -1;

    const chosen = () => select.options[select.selectedIndex];
    function sync() {
      input.disabled = select.disabled;
      const o = chosen(); input.value = o && o.value ? o.textContent : '';
      close();
    }
    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    function draw(query) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      shown = [...select.options].filter(o => o.value && words.every(w => (o.textContent + ' ' + o.value).toLowerCase().includes(w)));
      list.textContent = ''; let group = null;
      shown.forEach((o, i) => {
        const g = o.parentNode.tagName === 'OPTGROUP' ? o.parentNode.label : null;
        if (g && g !== group) { const h = document.createElement('li'); h.className = 'group'; h.setAttribute('role', 'presentation'); h.textContent = g; list.append(h); group = g; }
        const li = document.createElement('li'); li.id = list.id + '-' + i; li.setAttribute('role', 'option'); li.textContent = o.textContent;
        li.setAttribute('aria-selected', String(o.value === select.value));
        li.onmousedown = e => { e.preventDefault(); pick(i); };
        list.append(li);
      });
      if (!shown.length) { const li = document.createElement('li'); li.className = 'group'; li.textContent = 'No matches'; list.append(li); }
      list.hidden = false; input.setAttribute('aria-expanded', 'true');
    }
    function highlight(i) {
      if (!shown.length) return;
      active = (i + shown.length) % shown.length;
      list.querySelectorAll('[role=option]').forEach((li, j) => li.classList.toggle('on', j === active));
      const li = document.getElementById(list.id + '-' + active);
      input.setAttribute('aria-activedescendant', li.id);
      list.scrollTop = Math.max(0, li.offsetTop - list.clientHeight / 2);
    }
    function pick(i) {
      const o = shown[i]; if (!o) return;
      const changed = select.value !== o.value;
      select.value = o.value; sync();
      if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function open() { active = -1; draw(''); const i = shown.indexOf(chosen()); if (i >= 0) highlight(i); input.select(); }
    input.onfocus = open;
    input.onclick = () => { if (list.hidden) open(); };
    input.oninput = () => { draw(input.value); if (input.value.trim()) highlight(0); else active = -1; };
    input.onblur = sync;
    input.onkeydown = e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) open(); else highlight(active + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Enter') { e.preventDefault(); if (!list.hidden) pick(active < 0 ? 0 : active); }
      else if (e.key === 'Escape') { e.preventDefault(); sync(); }
    };
    new MutationObserver(sync).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    all.push(sync); sync();
  }
  root.FTCCombo = { enhance, sync: () => all.forEach(f => f()) };
})(window);
