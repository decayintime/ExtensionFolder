const KEY = 'extension_folders_v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const low = s => String(s).trim().toLowerCase();
const creator = x => String(x.author || /github\.com\/([^/]+)/i.exec(x.github || '')?.[1] || 'Unknown').trim();

export function group(list, moves = {}, query = '') {
  const map = new Map(), q = low(query);
  for (const x of list) {
    const name = moves[x.identifier || x.id] || creator(x);
    if (q && !low(`${x.name} ${name}`).includes(q)) continue;
    const k = low(name);
    if (!map.has(k)) map.set(k, { key: k, name, items: [] });
    map.get(k).items.push(x);
  }
  const out = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  out.forEach(f => f.items.sort((a, b) => String(a.name).localeCompare(String(b.name))));
  return out;
}

export function setup(ctx) {
  const state = { moves: {}, folders: [], open: [], ...load() };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* blocked */ } };
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

  const tab = ctx.ui.registerDrawerTab({
    id: 'extfolders', title: 'Extension Folders', shortName: 'Folders', headerTitle: 'Extension Folders',
    description: 'Extensions grouped by creator', keywords: ['extensions', 'folders', 'sort'],
    iconSvg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h6l2 2h10v11H3z"/></svg>',
  });
  const css = el('style', { textContent: `.xf{display:flex;flex-direction:column;gap:8px;padding:10px;font-size:14px}
.xf input,.xf select,.xf button{font:inherit;font-size:16px;min-height:42px;padding:8px;border-radius:10px;border:1px solid var(--lumiverse-border,#444);background:var(--lumiverse-fill-subtle,#222);color:var(--lumiverse-text,#eee);box-sizing:border-box}
.xf details{border:1px solid var(--lumiverse-border,#444);border-radius:10px}
.xf summary{padding:13px;font-weight:600;cursor:pointer}
.xf .row{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 10px;border-top:1px solid var(--lumiverse-border,#444)}
.xf .row>div{min-width:0;overflow-wrap:anywhere}.xf .row select{width:110px;flex:none}.xf small{display:block;opacity:.65}` });
  document.head.append(css);

  let list = [];
  const search = el('input', { type: 'search', placeholder: 'Search name or creator', oninput: () => draw() });
  const add = el('input', { placeholder: 'New folder name' });
  const body = el('div', { className: 'xf' });
  body.style.padding = '0';
  const addFolder = () => {
    const n = add.value.trim();
    if (n && !state.folders.some(f => low(f) === low(n))) state.folders.push(n);
    add.value = ''; save(); draw();
  };

  function draw() {
    const groups = group(list, state.moves, search.value);
    if (!search.value) for (const f of state.folders) if (!groups.some(g => g.key === low(f))) groups.push({ key: low(f), name: f, items: [] });
    const names = group(list, state.moves).map(g => g.name);
    for (const f of state.folders) if (!names.some(n => low(n) === low(f))) names.push(f);
    body.replaceChildren(...groups.map(g => {
      const d = el('details', { open: !!search.value || state.open.includes(g.key) }, el('summary', { textContent: `${g.name} (${g.items.length})` }));
      d.ontoggle = () => { if (search.value) return; state.open = state.open.filter(k => k !== g.key); if (d.open) state.open.push(g.key); save(); };
      for (const x of g.items) {
        const id = x.identifier || x.id;
        const sel = el('select', {}, el('option', { value: '', textContent: 'Move…' }), el('option', { value: '*', textContent: 'By creator' }),
          ...names.filter(n => low(n) !== g.key).map(n => el('option', { value: n, textContent: n })));
        sel.onchange = () => { if (sel.value === '*') delete state.moves[id]; else if (sel.value) state.moves[id] = sel.value; save(); draw(); };
        d.append(el('div', { className: 'row' }, el('div', {}, x.name || id, el('small', { textContent: `v${x.version || '?'}${x.enabled === false ? ' · off' : ''}` })), sel));
      }
      const i = state.folders.findIndex(f => low(f) === g.key);
      if (i >= 0) d.append(el('div', { className: 'row' }, el('button', { textContent: 'Delete folder', onclick: () => {
        state.folders.splice(i, 1);
        for (const k in state.moves) if (low(state.moves[k]) === g.key) delete state.moves[k];
        save(); draw();
      } })));
      return d;
    }));
  }

  async function refresh() {
    body.textContent = 'Loading…';
    try {
      const r = await fetch('/api/v1/spindle', { credentials: 'include' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      list = Array.isArray(j) ? j : j.data || j.extensions;
      if (!Array.isArray(list)) throw new Error('unexpected response');
      draw();
    } catch (e) { body.textContent = 'Could not load extensions: ' + e.message; }
  }

  const top = el('div', { className: 'xf' }, search, add,
    el('button', { textContent: '+ Add folder', onclick: addFolder }), el('button', { textContent: '↻ Refresh', onclick: refresh }), body);
  tab.root.append(top);
  refresh();
  return () => { tab.destroy(); css.remove(); };
}
