import { h, openSheet, toast, MEALS } from './ui.js';
import { store, getPlan, getShopping, saveShopping, recipeById, photoUrl } from './db.js';
import { visibleDays, weekLabel } from './week.js';
import { openPhoto } from './recipes.js';

const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Gather ingredient lines from the planned meals. Batch recipes count once. */
function buildItems(plan) {
  const items = new Map();
  const batchSeen = new Set();
  const noIngredients = new Set();
  const photoOnly = new Map();
  let hasBatch = false;
  for (const d of visibleDays()) {
    for (const m of MEALS) {
      const r = recipeById(plan.slots[`${d.key}-${m.key}`]);
      if (!r) continue;
      if (!r.ingredients.length) {
        if (r.ingredientsPhoto) photoOnly.set(r.id, r);
        else noIngredients.add(r.name);
      }
      if (r.tags.includes('batch')) {
        hasBatch = true;
        if (batchSeen.has(r.id)) continue;
        batchSeen.add(r.id);
      }
      for (const ing of r.ingredients) {
        const key = 'i:' + norm(ing);
        let it = items.get(key);
        if (!it) { it = { key, text: ing.trim(), count: 0, from: new Set() }; items.set(key, it); }
        it.count++;
        it.from.add(r.name);
      }
    }
  }
  return { items: [...items.values()], noIngredients: [...noIngredients], photoOnly: [...photoOnly.values()], hasBatch };
}

export async function renderShopping(root, stillCurrent) {
  const ws = store.weekStart;
  const [plan, shop] = await Promise.all([getPlan(ws), getShopping(ws)]);
  if (!stillCurrent()) return;

  const { items: planned, noIngredients, photoOnly, hasBatch } = buildItems(plan);
  const items = [
    ...planned,
    ...shop.extras.map((x) => ({ key: 'x:' + norm(x), text: x, count: 1, from: new Set(), extra: x })),
  ];
  const checked = new Set(shop.checked);
  const ordered = [...items.filter((i) => !checked.has(i.key)), ...items.filter((i) => checked.has(i.key))];
  const left = items.filter((i) => !checked.has(i.key));

  const persist = async () => {
    shop.checked = [...checked].filter((k) => items.some((i) => i.key === k));
    await saveShopping(shop);
    store.rerender();
  };

  const row = (it) => h('li', { class: 'check-row' + (checked.has(it.key) ? ' done' : '') },
    h('label', {},
      h('input', {
        type: 'checkbox', checked: checked.has(it.key),
        onchange: (e) => { if (e.target.checked) checked.add(it.key); else checked.delete(it.key); persist(); },
      }),
      h('span', { class: 'check-text' },
        h('span', {}, it.text, it.count > 1 ? h('b', { class: 'count' }, ` ×${it.count}`) : null),
        it.from.size ? h('small', {}, [...it.from].join(', ')) : null,
        it.extra ? h('small', {}, 'Extra') : null)),
    it.extra ? h('button', {
      class: 'icon-btn small', 'aria-label': 'Remove ' + it.text,
      onclick: async () => {
        shop.extras = shop.extras.filter((x) => x !== it.extra);
        checked.delete(it.key);
        await persist();
      },
    }, '✕') : null);

  const addInput = h('input', { type: 'text', placeholder: 'Add something else (e.g. bin bags)', autocomplete: 'off' });
  const addForm = h('form', {
    class: 'add-form',
    onsubmit: async (e) => {
      e.preventDefault();
      const v = addInput.value.trim();
      if (!v) return;
      if (items.some((i) => i.key === 'x:' + norm(v) || i.key === 'i:' + norm(v))) { toast('Already on the list'); return; }
      shop.extras.push(v);
      await persist();
    },
  }, addInput, h('button', { class: 'btn primary', type: 'submit' }, 'Add'));

  const label = weekLabel(ws);
  const canShare = !!navigator.share;

  root.replaceChildren(
    h('header', { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Shopping'), h('small', { class: 'muted' }, `${label.rel ? label.rel + ' · ' : ''}${label.main}`)),
      items.length ? h('button', { class: 'btn primary small', onclick: () => shareList(left, label.main) }, canShare ? 'Share' : 'Copy') : null),
    items.length
      ? h('p', { class: 'muted small' }, `${left.length} to get · ${items.length - left.length} ticked${hasBatch ? ' · batch recipes counted once' : ''}`)
      : photoOnly.length ? null
        : h('p', { class: 'empty' }, 'Nothing on the list yet. Plan some meals on the Week tab and make sure your recipes have ingredients.'),
    photoOnly.length
      ? h('div', { class: 'photo-list' },
        h('h3', {}, '📷 Check these photos'),
        h('div', { class: 'list' }, photoOnly.map((r) => h('button', {
          class: 'row', onclick: () => openPhoto(photoUrl(r, 'ingredientsPhoto')),
        },
        h('img', { class: 'thumb', src: photoUrl(r, 'ingredientsPhoto'), alt: '' }),
        h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, r.name), h('span', { class: 'row-sub' }, 'Tap to see ingredients'))))))
      : null,
    noIngredients.length
      ? h('p', { class: 'note' }, `No ingredients for: ${noIngredients.join(', ')}. Add them (or a photo) in Recipes so they show up here.`)
      : null,
    h('ul', { class: 'checklist' }, ordered.map(row)),
    addForm,
    checked.size ? h('button', {
      class: 'btn small', onclick: async () => { checked.clear(); await persist(); },
    }, 'Untick everything') : null,
  );
}

async function shareList(left, weekText) {
  if (!left.length) { toast('Everything is ticked off 🎉'); return; }
  const text = `Shopping list (${weekText})\n` + left.map((i) => `• ${i.text}${i.count > 1 ? ` ×${i.count}` : ''}`).join('\n');
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied, ready to paste');
  } catch {
    const ta = h('textarea', { rows: 12, readonly: true, value: text });
    openSheet(h('div', {}, h('h2', {}, 'Copy your list'), h('p', { class: 'muted' }, 'Long-press to select and copy.'), ta));
    ta.select();
  }
}
