import {
  h, openSheet, replaceSheet, closeSheet, toast, DAYS, MEALS, TAGS, parseIso, addDays, iso, fmtDay,
} from './ui.js';
import { store, getPlan, savePlan, recipeById, setSetting, saveRecipe, newId } from './db.js';
import { recipeRow, recipeView, reviewForm } from './recipes.js';

export const visibleDays = () => (store.showWeekend ? DAYS : DAYS.slice(0, 5));

export function weekLabel(ws) {
  const rel = ws === store.thisWeek ? 'This week'
    : ws === iso(addDays(parseIso(store.thisWeek), 7)) ? 'Next week'
      : ws === iso(addDays(parseIso(store.thisWeek), -7)) ? 'Last week'
        : null;
  return { main: 'w/c ' + fmtDay(parseIso(ws)), rel };
}

function shiftWeek(n) {
  store.weekStart = iso(addDays(parseIso(store.weekStart), 7 * n));
  store.rerender();
}

export async function renderWeek(root, stillCurrent) {
  const ws = store.weekStart;
  const plan = await getPlan(ws);
  if (!stillCurrent()) return;
  const monday = parseIso(ws);
  const todayIso = iso(new Date());
  const label = weekLabel(ws);

  const cell = (d, m) => {
    const key = `${d.key}-${m.key}`;
    const r = recipeById(plan.slots[key]);
    return h('td', {}, h('button', {
      class: 'cell' + (r ? ' filled' : ''),
      'aria-label': `${d.name} ${m.label}: ${r ? r.name : 'empty'}`,
      onclick: () => (r ? cellActions(plan, key, r, d, m) : openPicker(plan, key, d, m)),
    }, r ? h('span', { class: 'clamp' }, r.name) : h('span', { class: 'plus' }, '+')));
  };

  root.replaceChildren(
    h('div', { class: 'week-nav' },
      h('button', { class: 'icon-btn', 'aria-label': 'Previous week', onclick: () => shiftWeek(-1) }, '‹'),
      h('div', { class: 'week-title' },
        h('div', {}, label.main),
        label.rel ? h('small', {}, label.rel) : h('button', {
          class: 'link', onclick: () => { store.weekStart = store.thisWeek; store.rerender(); },
        }, 'Back to this week')),
      h('button', { class: 'icon-btn', 'aria-label': 'Next week', onclick: () => shiftWeek(1) }, '›')),
    h('table', { class: 'grid' },
      h('thead', {}, h('tr', {}, h('th'), MEALS.map((m) => h('th', {}, m.label)))),
      h('tbody', {}, visibleDays().map((d) => {
        const date = addDays(monday, DAYS.indexOf(d));
        return h('tr', { class: iso(date) === todayIso ? 'today' : null },
          h('th', { class: 'day' }, h('div', {}, d.short), h('small', {}, date.getDate())),
          MEALS.map((m) => cell(d, m)));
      }))),
    mealSummary(plan),
    h('div', { class: 'toolbar' },
      h('label', { class: 'switch' },
        h('input', {
          type: 'checkbox', checked: store.showWeekend,
          onchange: async (e) => {
            store.showWeekend = e.target.checked;
            await setSetting('showWeekend', store.showWeekend);
            store.rerender();
          },
        }),
        h('span', {}, 'Weekend')),
      h('button', { class: 'btn small', onclick: () => copyLastWeek(plan) }, 'Copy last week'),
      h('button', { class: 'btn small', onclick: () => clearWeek(plan) }, 'Clear')),
  );
}

/** "5× Banana · 3× Chilli · 1× Toast" for the days on show. */
function mealSummary(plan) {
  const counts = new Map();
  let filled = 0;
  const days = visibleDays();
  for (const d of days) {
    for (const m of MEALS) {
      const r = recipeById(plan.slots[`${d.key}-${m.key}`]);
      if (!r) continue;
      filled++;
      counts.set(r.name, (counts.get(r.name) || 0) + 1);
    }
  }
  if (!filled) return null;
  const sorted = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return h('div', { class: 'summary' },
    h('div', { class: 'summary-head' }, `${filled} of ${days.length * MEALS.length} meals planned`),
    h('div', { class: 'summary-items' }, sorted.map(([name, n]) => h('span', { class: 'summary-item' }, h('b', {}, `${n}×`), ' ', name))));
}

async function copyLastWeek(plan) {
  const prev = await getPlan(iso(addDays(parseIso(plan.weekStart), -7)));
  if (!Object.values(prev.slots).some(Boolean)) { toast('Nothing was planned the week before'); return; }
  if (Object.values(plan.slots).some(Boolean) && !confirm('Replace this week’s plan with the week before’s?')) return;
  plan.slots = { ...prev.slots };
  await savePlan(plan);
  store.rerender();
  toast('Copied');
}

async function clearWeek(plan) {
  if (!Object.values(plan.slots).some(Boolean)) return;
  if (!confirm('Clear every meal for this week?')) return;
  plan.slots = {};
  await savePlan(plan);
  store.rerender();
}

function cellActions(plan, key, r, d, m) {
  openSheet(h('div', {},
    h('p', { class: 'muted' }, `${d.name} · ${m.label}`),
    h('h2', {}, r.name),
    h('div', { class: 'stack' },
      h('button', { class: 'btn', onclick: () => replaceSheet(recipeView(r)) }, '📖 View recipe'),
      h('button', {
        class: 'btn',
        onclick: () => {
          const day = iso(addDays(parseIso(plan.weekStart), DAYS.indexOf(d)));
          replaceSheet(reviewForm(r, day > iso(new Date()) ? iso(new Date()) : day));
        },
      }, '⭐ Review this meal'),
      h('button', { class: 'btn', onclick: () => replaceSheet(pickerContent(plan, key, d, m)) }, '🔁 Change'),
      r.tags.includes('batch')
        ? h('button', { class: 'btn', onclick: () => replaceSheet(batchHelper(plan, r, key)) }, '🍲 Add to more days')
        : null,
      h('button', {
        class: 'btn danger',
        onclick: async () => {
          delete plan.slots[key];
          await savePlan(plan);
          store.rerender();
          closeSheet();
        },
      }, 'Clear this meal'))));
}

function openPicker(plan, key, d, m) {
  const el = pickerContent(plan, key, d, m);
  openSheet(el);
}

function pickerContent(plan, key, d, m) {
  let q = '';
  let tag = null;
  const list = h('div', { class: 'list' });

  async function choose(r) {
    plan.slots[key] = r.id;
    await savePlan(plan);
    store.rerender();
    if (r.tags.includes('batch')) replaceSheet(batchHelper(plan, r, key));
    else closeSheet();
  }

  async function quickAdd() {
    const name = q.trim();
    const r = { id: newId(), name, meals: [m.key], tags: [], ingredients: [name], method: '', photo: null };
    await saveRecipe(r);
    toast(`Added “${name}” to your recipes`);
    choose(r);
  }

  function draw() {
    const ql = q.trim().toLowerCase();
    const match = (r) => (!ql || r.name.toLowerCase().includes(ql)) && (!tag || r.tags.includes(tag));
    const suited = store.recipes.filter((r) => match(r) && r.meals.includes(m.key));
    const other = store.recipes.filter((r) => match(r) && !r.meals.includes(m.key));
    const exact = store.recipes.some((r) => r.name.toLowerCase() === ql);
    list.replaceChildren(
      ...suited.map((r) => recipeRow(r, () => choose(r))),
      ...(other.length ? [h('div', { class: 'list-sub' }, suited.length ? 'Other recipes' : `Nothing tagged for ${m.label.toLowerCase()}${ql || tag ? ' matches' : ' yet'}. All recipes:`)] : []),
      ...other.map((r) => recipeRow(r, () => choose(r))),
      ...(ql && !exact ? [h('button', { class: 'row add-row', onclick: quickAdd }, `+ Add “${q.trim()}” as a new recipe`)] : []),
      ...(!store.recipes.length && !ql ? [h('p', { class: 'empty' }, 'No recipes yet. Type a name above (e.g. “Banana”) to add one.')] : []),
    );
  }

  const chips = h('div', { class: 'chips' }, TAGS.map((t) => {
    const b = h('button', {
      class: 'chip',
      onclick: () => {
        tag = tag === t.key ? null : t.key;
        chips.querySelectorAll('.chip').forEach((c) => c.classList.remove('on'));
        if (tag) b.classList.add('on');
        draw();
      },
    }, t.label);
    return b;
  }));

  const search = h('input', {
    type: 'search', class: 'search', placeholder: 'Search, or type a new meal…',
    oninput: (e) => { q = e.target.value; draw(); },
    onkeydown: (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = list.querySelector('.row');
      if (first) first.click();
    },
  });

  draw();
  return h('div', {}, h('h2', {}, `${d.name} · ${m.label}`), search, chips, list);
}

function batchHelper(plan, r, fromKey) {
  const meals = r.meals.length ? MEALS.filter((m) => r.meals.includes(m.key)) : MEALS;
  const sel = new Set();
  return h('div', {},
    h('h2', {}, '🍲 Batch cook'),
    h('p', { class: 'muted' }, `Eating ${r.name} again this week? Tap the other meals to fill them too. Batch recipes only go on the shopping list once.`),
    h('table', { class: 'grid batch' },
      h('thead', {}, h('tr', {}, h('th'), meals.map((m) => h('th', {}, m.label)))),
      h('tbody', {}, visibleDays().map((d) => h('tr', {},
        h('th', { class: 'day' }, d.short),
        meals.map((m) => {
          const k = `${d.key}-${m.key}`;
          const cur = recipeById(plan.slots[k]);
          if (cur && cur.id === r.id) {
            return h('td', {}, h('button', { class: 'cell filled', disabled: true }, '✓'));
          }
          const b = h('button', {
            class: 'cell',
            onclick: () => {
              if (sel.has(k)) sel.delete(k); else sel.add(k);
              b.classList.toggle('picked', sel.has(k));
              b.replaceChildren(h('span', { class: 'clamp' }, sel.has(k) ? r.name : (cur ? cur.name : '+')));
            },
          }, h('span', { class: 'clamp' }, cur ? cur.name : '+'));
          return h('td', {}, b);
        }))))),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => closeSheet() }, 'Skip'),
      h('button', {
        class: 'btn primary',
        onclick: async () => {
          for (const k of sel) plan.slots[k] = r.id;
          await savePlan(plan);
          store.rerender();
          closeSheet();
        },
      }, 'Done')),
  );
}
