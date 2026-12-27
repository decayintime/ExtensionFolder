const KEY = 'extension_folders_v2';
const BY = /^\s*v\d[\w.+-]*\s*by\s+(.+?)\s*(?:Operator|User)?\s*$/i;

export function setup() {
  let state = { moves: {}, open: [] };
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY))); } catch { /* first run */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* blocked */ } };
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const css = el('style', { textContent: `.xf-h,.xf-t{box-sizing:border-box;width:100%;flex:none;grid-column:1/-1;font:inherit;font-size:14px;background:none;border:0;border-bottom:1px solid var(--lumiverse-border,#444);border-radius:0;color:var(--lumiverse-text,#eee)}
.xf-h{display:flex;align-items:center;gap:8px;min-height:38px;padding:6px 4px;text-align:left;font-weight:500;cursor:pointer}
.xf-h::before{content:'›';width:10px;opacity:.6;transition:transform .15s}.xf-h[aria-expanded=true]::before{transform:rotate(90deg)}
.xf-h span{margin-left:auto;font-size:12px;opacity:.55}
.xf-t{padding:8px 4px}.xf-t summary{font-size:12px;opacity:.7;cursor:pointer}
.xf-t select,.xf-t input,.xf-t button{width:100%;box-sizing:border-box;margin-top:8px;min-height:38px;font-size:16px;border-radius:6px;border:1px solid var(--lumiverse-border,#444);background:var(--lumiverse-bg,#1a1a1c);color:inherit;padding:6px 8px}
.xf-hide{display:none!important}` });
  document.head.append(css);

  // Each card holds one "v1.0 by name" line. Climb until the parent holds several: that parent is the list.
  function findCards() {
    const hits = [...document.querySelectorAll('div,span,p')].filter(n => BY.test(n.textContent) && ![...n.children].some(c => BY.test(c.textContent)));
    const lists = new Map();
    for (const hit of hits) {
      let card = hit;
      while (card.parentElement && card.parentElement !== document.body && hits.filter(h => card.parentElement.contains(h)).length < 2) card = card.parentElement;
      const list = card.parentElement;
      if (!list || list === document.body) continue;
      let line = hit; // the name is the first non-empty sibling above the version line
      while (line !== card && !line.previousElementSibling?.textContent.trim()) line = line.parentElement;
      const title = (line.previousElementSibling || hit).textContent.trim();
      if (!lists.has(list)) lists.set(list, []);
      lists.get(list).push({ card, title, creator: BY.exec(hit.textContent)[1] });
    }
    return lists;
  }

  let toolbar, pick, name;
  function buildToolbar() {
    pick = el('select'); name = el('input', { placeholder: 'Folder name (empty = creator)' });
    const move = el('button', { type: 'button', textContent: 'Move', onclick: () => {
      if (!pick.value) return;
      const n = name.value.trim();
      if (n) state.moves[pick.value] = n; else delete state.moves[pick.value];
      name.value = ''; save(); run();
    } });
    toolbar = el('details', { className: 'xf-t' }, el('summary', { textContent: 'Organize folders' }), pick, name, move);
  }
  buildToolbar();

  const headers = new Map();
  function arrange(list, items) {
    const style = getComputedStyle(list);
    if (!/flex|grid/.test(style.display)) { list.style.display = 'flex'; list.style.flexDirection = 'column'; }
    const groups = new Map();
    for (const it of items) {
      const folder = state.moves[it.title] || it.creator, k = folder.toLowerCase();
      if (!groups.has(k)) groups.set(k, { folder, items: [] });
      groups.get(k).items.push(it);
    }
    const titles = items.map(i => i.title);
    if (pick.options.length !== titles.length + 1) pick.replaceChildren(el('option', { value: '', textContent: 'Pick an extension' }), ...[...titles].sort().map(t => el('option', { value: t, textContent: t })));
    const first = [...list.children].indexOf(items[0].card);
    [...list.children].forEach((c, i) => { c.style.order = i < first ? '0' : '1000000'; });
    toolbar.style.order = '1';
    if (toolbar.parentElement !== list) list.append(toolbar);
    const used = new Set();
    let order = 10;
    for (const k of [...groups.keys()].sort()) {
      const g = groups.get(k), open = state.open.includes(k);
      let h = headers.get(k);
      if (!h) {
        h = el('button', { type: 'button', className: 'xf-h' });
        h.onclick = () => { state.open = state.open.includes(k) ? state.open.filter(x => x !== k) : [...state.open, k]; save(); run(); };
        headers.set(k, h);
      }
      const sig = `${g.folder}|${g.items.length}`;
      if (h.dataset.sig !== sig) { h.dataset.sig = sig; h.replaceChildren(g.folder, el('span', { textContent: String(g.items.length) })); }
      h.setAttribute('aria-expanded', String(open));
      h.style.marginTop = `-${parseFloat(style.rowGap) || 0}px`; // rows sit flush, divided by hairlines
      h.style.order = String(order++);
      if (h.parentElement !== list) list.append(h);
      used.add(h);
      for (const it of g.items) { it.card.style.order = String(order++); it.card.classList.toggle('xf-hide', !open); }
    }
    list.querySelectorAll(':scope > .xf-h').forEach(h => { if (!used.has(h)) h.remove(); });
  }

  let timer = null;
  const watch = () => observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  function run() {
    timer = null;
    observer.disconnect(); // don't react to our own edits
    try { for (const [list, items] of findCards()) if (items.length > 1) arrange(list, items); }
    catch (e) { console.warn('[ExtensionFolders]', e); }
    watch();
  }
  const observer = new MutationObserver(() => { if (!timer) timer = setTimeout(run, 200); });
  run();

  return () => {
    observer.disconnect(); clearTimeout(timer);
    document.querySelectorAll('.xf-h,.xf-t').forEach(n => n.remove());
    document.querySelectorAll('.xf-hide').forEach(n => n.classList.remove('xf-hide'));
    css.remove();
  };
}
