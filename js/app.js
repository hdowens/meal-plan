import { iso, mondayOf, toast } from './ui.js';
import { store, loadRecipes, getSetting, setSetting, put } from './db.js';
import { renderWeek } from './week.js';
import { renderRecipes } from './recipes.js';
import { renderShopping } from './shopping.js';

const TABS = { week: renderWeek, recipes: renderRecipes, shopping: renderShopping };
const main = document.getElementById('main');
let current = 'week';
let token = 0;

store.rerender = () => {
  const t = ++token;
  return Promise.resolve()
    .then(() => TABS[current](main, () => t === token))
    .catch(showError);
};

function showError(err) {
  console.error(err);
  toast('Something went wrong: ' + ((err && err.message) || err));
}
window.addEventListener('error', (e) => showError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason));

function go(tab) {
  current = tab;
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  window.scrollTo(0, 0);
  store.rerender();
}

const SEED = [
  { id: 'seed-banana', name: 'Banana', meals: ['breakfast'], tags: ['easy'], ingredients: ['Banana'], method: '', photo: null },
  { id: 'seed-porridge', name: 'Porridge', meals: ['breakfast'], tags: ['easy'], ingredients: ['Porridge oats', 'Milk'], method: 'Half a mug of oats, a mug of milk. Microwave 2–3 min, stirring halfway.', photo: null },
  { id: 'seed-toast', name: 'Toast', meals: ['breakfast'], tags: ['easy'], ingredients: ['Bread', 'Butter'], method: '', photo: null },
];

function checkNewWeek() {
  const now = iso(mondayOf(new Date()));
  if (now === store.thisWeek) return;
  if (store.weekStart === store.thisWeek) store.weekStart = now;
  store.thisWeek = now;
  store.rerender();
}

async function start() {
  store.thisWeek = store.weekStart = iso(mondayOf(new Date()));
  store.showWeekend = await getSetting('showWeekend', false);
  if (!(await getSetting('seeded', false))) {
    for (const r of SEED) await put('recipes', r);
    await setSetting('seeded', true);
  }
  await loadRecipes();

  document.querySelectorAll('.tabbar button').forEach((b) => { b.onclick = () => go(b.dataset.tab); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkNewWeek(); });
  go('week');

  // Ask the browser not to clear our data when the phone is low on space.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

start().catch((err) => {
  console.error(err);
  main.textContent = 'Something went wrong starting the app: ' + err.message;
});
