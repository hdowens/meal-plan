// Everything is stored on the phone in IndexedDB (it can hold photos).
const DB_NAME = 'mealplan';
const STORES = ['recipes', 'plan', 'shopping', 'settings'];
let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('recipes', { keyPath: 'id' });
        d.createObjectStore('plan', { keyPath: 'weekStart' });
        d.createObjectStore('shopping', { keyPath: 'weekStart' });
        d.createObjectStore('settings', { keyPath: 'key' });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  return dbPromise;
}

const wrap = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = (t) => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });

export async function get(store, key) {
  const d = await open();
  return wrap(d.transaction(store).objectStore(store).get(key));
}
export async function getAll(store) {
  const d = await open();
  return wrap(d.transaction(store).objectStore(store).getAll());
}
export async function put(store, value) {
  const d = await open();
  const t = d.transaction(store, 'readwrite');
  t.objectStore(store).put(value);
  return done(t);
}
export async function del(store, key) {
  const d = await open();
  const t = d.transaction(store, 'readwrite');
  t.objectStore(store).delete(key);
  return done(t);
}
/** Wipe everything and write the given data, all-or-nothing. */
export async function replaceAll(data) {
  const d = await open();
  const t = d.transaction(STORES, 'readwrite');
  for (const s of STORES) {
    const os = t.objectStore(s);
    os.clear();
    for (const item of data[s] || []) os.put(item);
  }
  return done(t);
}

// ---- App-level helpers ----
export const store = {
  recipes: [],
  weekStart: null,   // ISO date of the Monday being viewed
  thisWeek: null,    // ISO date of the current Monday
  showWeekend: false,
  rerender: () => {},
};

export async function loadRecipes() {
  store.recipes = (await getAll('recipes')).sort((a, b) => a.name.localeCompare(b.name));
  return store.recipes;
}
export const recipeById = (id) => (id ? store.recipes.find((r) => r.id === id) : undefined);
export async function saveRecipe(r) { await put('recipes', r); await loadRecipes(); }
export async function deleteRecipe(id) { await del('recipes', id); await loadRecipes(); }

export async function getPlan(weekStart) {
  return (await get('plan', weekStart)) || { weekStart, slots: {} };
}
export const savePlan = (p) => put('plan', p);

export async function getShopping(weekStart) {
  return (await get('shopping', weekStart)) || { weekStart, checked: [], extras: [] };
}
export const saveShopping = (s) => put('shopping', s);

export async function getSetting(key, fallback) {
  const r = await get('settings', key);
  return r ? r.value : fallback;
}
export const setSetting = (key, value) => put('settings', { key, value });

export function newId() {
  if (self.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// Object URLs for photos, reused until the photo changes.
const photoUrls = new Map();
/** field: 'photo' (the recipe) or 'ingredientsPhoto'. */
export function photoUrl(r, field = 'photo') {
  if (!r || !r[field]) return null;
  const key = `${r.id}:${field}`;
  const c = photoUrls.get(key);
  if (c && c.blob === r[field]) return c.url;
  if (c) URL.revokeObjectURL(c.url);
  const url = URL.createObjectURL(r[field]);
  photoUrls.set(key, { blob: r[field], url });
  return url;
}
