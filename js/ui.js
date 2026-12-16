// Small UI helpers: element builder, bottom sheets, toasts, dates, constants.

export const DAYS = [
  { key: 'mon', short: 'Mon', name: 'Monday' },
  { key: 'tue', short: 'Tue', name: 'Tuesday' },
  { key: 'wed', short: 'Wed', name: 'Wednesday' },
  { key: 'thu', short: 'Thu', name: 'Thursday' },
  { key: 'fri', short: 'Fri', name: 'Friday' },
  { key: 'sat', short: 'Sat', name: 'Saturday' },
  { key: 'sun', short: 'Sun', name: 'Sunday' },
];
export const MEALS = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
];
export const TAGS = [
  { key: 'easy', label: 'Easy' },
  { key: 'batch', label: 'Batch' },
  { key: 'one-off', label: 'One-off' },
];

export const RATINGS = [
  { key: 'loved', emoji: '😋', label: 'Loved it' },
  { key: 'ok', emoji: '🙂', label: 'It was OK' },
  { key: 'nope', emoji: '👎', label: 'Didn’t work' },
];

/** Build a DOM element. Children can be nodes, strings, arrays, or null/false (skipped). */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

// ---- Bottom sheets (Android back button closes them) ----
const sheets = [];

export function openSheet(content, opts = {}) {
  const panel = h('div', { class: 'sheet' + (opts.full ? ' full' : '') }, content);
  const backdrop = h('div', {
    class: 'backdrop',
    onclick: (e) => { if (e.target === backdrop) closeSheet(); },
  }, panel);
  document.body.append(backdrop);
  document.body.classList.add('sheet-open');
  sheets.push({ backdrop, panel });
  history.pushState({ sheet: sheets.length }, '');
}

/** Swap what the top sheet shows, without touching history. */
export function replaceSheet(content) {
  const top = sheets[sheets.length - 1];
  if (!top) return openSheet(content);
  top.panel.replaceChildren(content);
  top.panel.scrollTop = 0;
}

export function closeSheet() {
  if (sheets.length) history.back();
}

window.addEventListener('popstate', (e) => {
  const depth = (e.state && e.state.sheet) || 0;
  while (sheets.length > depth) sheets.pop().backdrop.remove();
  if (!sheets.length) document.body.classList.remove('sheet-open');
});
// A reload can leave a stale sheet entry in history; neutralise it.
if (history.state && history.state.sheet) history.replaceState(null, '');

// ---- Toast ----
let toastTimer;
export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status' }); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---- Dates (local time, weeks start Monday) ----
export function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parseIso(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return addDays(x, -((x.getDay() + 6) % 7));
}
export const fmtDay = (d) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDate = (d) => d.toLocaleDateString('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short',
  year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
});
