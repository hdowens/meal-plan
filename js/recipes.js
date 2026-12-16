import {
  h, openSheet, replaceSheet, closeSheet, toast, MEALS, TAGS, RATINGS, iso, parseIso, fmtDate,
} from './ui.js';
import {
  store, saveRecipe, deleteRecipe, newId, photoUrl, loadRecipes, getAll, replaceAll, getSetting, recipeById,
} from './db.js';

// ---- Reviews ----
/** Newest first. */
const reviewsOf = (r) => [...(r.reviews || [])].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
const ratingOf = (key) => RATINGS.find((x) => x.key === key);

// ---- Shared bits (also used by the Week tab) ----
export function thumb(r) {
  const u = photoUrl(r);
  return u
    ? h('img', { class: 'thumb', src: u, alt: '' })
    : h('span', { class: 'thumb ph' }, (r.name.trim()[0] || '?').toUpperCase());
}

export function tagLine(r) {
  const bits = [
    ...MEALS.filter((m) => r.meals.includes(m.key)).map((m) => m.label),
    ...TAGS.filter((t) => r.tags.includes(t.key)).map((t) => t.label),
  ];
  return h('span', { class: 'row-sub' }, bits.join(' · '));
}

export function recipeRow(r, onclick) {
  const last = reviewsOf(r)[0];
  const rating = last && ratingOf(last.rating);
  return h('button', { class: 'row', onclick },
    thumb(r),
    h('span', { class: 'row-main' },
      h('span', { class: 'row-title' }, r.name, rating ? ` ${rating.emoji}` : null),
      tagLine(r),
      last && last.note ? h('span', { class: 'row-note' }, last.note) : null));
}

// ---- Recipes tab ----
const filter = { q: '', chip: null };
const CHIPS = [
  ...MEALS.map((m) => ({ key: m.key, label: m.label, test: (r) => r.meals.includes(m.key) })),
  ...TAGS.map((t) => ({ key: t.key, label: t.label, test: (r) => r.tags.includes(t.key) })),
];

export function renderRecipes(root) {
  const list = h('div', { class: 'list' });

  const draw = () => {
    const q = filter.q.trim().toLowerCase();
    const chip = CHIPS.find((c) => c.key === filter.chip);
    const rs = store.recipes.filter((r) =>
      (!q || r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.toLowerCase().includes(q))) &&
      (!chip || chip.test(r)));
    list.replaceChildren(...(rs.length
      ? rs.map((r) => recipeRow(r, () => openSheet(recipeView(r))))
      : [h('p', { class: 'empty' }, store.recipes.length
        ? 'No matches.'
        : 'No recipes yet. Tap “Add recipe” to start your bank.')]));
  };

  const chips = h('div', { class: 'chips' }, CHIPS.map((c) => {
    const b = h('button', {
      class: 'chip' + (filter.chip === c.key ? ' on' : ''),
      onclick: () => {
        filter.chip = filter.chip === c.key ? null : c.key;
        chips.querySelectorAll('.chip').forEach((x) => x.classList.remove('on'));
        if (filter.chip) b.classList.add('on');
        draw();
      },
    }, c.label);
    return b;
  }));

  const search = h('input', {
    type: 'search', class: 'search', placeholder: 'Search recipes or ingredients…', value: filter.q,
    oninput: (e) => { filter.q = e.target.value; draw(); },
  });

  root.replaceChildren(
    h('header', { class: 'page-head' },
      h('h1', {}, 'Recipes'),
      h('button', { class: 'icon-btn', 'aria-label': 'Backup options', onclick: openBackupMenu }, '⋮')),
    search,
    chips,
    list,
    h('button', { class: 'fab', onclick: () => openSheet(recipeForm()) }, '+ Add recipe'),
  );
  draw();
}

// ---- View one recipe ----
export function recipeView(r) {
  const u = photoUrl(r);
  const iu = photoUrl(r, 'ingredientsPhoto');
  const empty = !u && !iu && !r.ingredients.length && !r.method;
  return h('div', { class: 'recipe-view' },
    h('h2', {}, r.name),
    tagLine(r),
    u ? h('img', { class: 'photo', src: u, alt: 'Recipe photo', onclick: () => openPhoto(u) }) : null,
    u || iu ? h('p', { class: 'muted small' }, 'Tap a photo to see it full screen.') : null,
    r.ingredients.length || iu ? h('h3', {}, 'Ingredients') : null,
    iu ? h('img', { class: 'photo', src: iu, alt: 'Ingredients photo', onclick: () => openPhoto(iu) }) : null,
    r.ingredients.length ? h('ul', { class: 'ingredients' }, r.ingredients.map((i) => h('li', {}, i))) : null,
    r.method ? [h('h3', {}, 'Method'), h('p', { class: 'method' }, r.method)] : null,
    empty ? h('p', { class: 'muted' }, 'Nothing added yet. Tap Edit to add ingredients, a method or a photo.') : null,
    reviewsSection(r),
    h('div', { class: 'actions' },
      h('button', {
        class: 'btn danger',
        onclick: async () => {
          if (!confirm(`Delete “${r.name}”?`)) return;
          await deleteRecipe(r.id);
          store.rerender();
          closeSheet();
          toast('Recipe deleted');
        },
      }, 'Delete'),
      h('button', { class: 'btn primary', onclick: () => replaceSheet(recipeForm(r)) }, 'Edit')),
  );
}

function reviewsSection(r) {
  const reviews = reviewsOf(r);
  return h('div', { class: 'reviews' },
    h('div', { class: 'reviews-head' },
      h('h3', {}, 'Reviews'),
      h('button', { class: 'btn small', onclick: () => replaceSheet(reviewForm(r, iso(new Date()))) }, '＋ Add review')),
    reviews.length
      ? h('ul', { class: 'review-list' }, reviews.map((rv) => {
        const rating = ratingOf(rv.rating);
        return h('li', { class: 'review' },
          h('div', { class: 'review-top' },
            h('span', {}, rating ? `${rating.emoji} ${rating.label}` : '📝 Note'),
            h('small', { class: 'muted' }, fmtDate(parseIso(rv.date))),
            h('button', {
              class: 'icon-btn small', 'aria-label': 'Delete review',
              onclick: async () => {
                if (!confirm('Delete this review?')) return;
                const fresh = recipeById(r.id);
                await saveRecipe({ ...fresh, reviews: (fresh.reviews || []).filter((x) => x.id !== rv.id) });
                store.rerender();
                replaceSheet(recipeView(recipeById(r.id)));
              },
            }, '✕')),
          rv.note ? h('p', { class: 'review-note' }, rv.note) : null);
      }))
      : h('p', { class: 'muted small' }, 'No reviews yet. After you’ve made it, note what worked and what didn’t.'));
}

/** Review a recipe; dateIso is the day it was eaten. */
export function reviewForm(r, dateIso) {
  let rating = null;
  const date = h('input', { type: 'date', value: dateIso, max: iso(new Date()) });
  const note = h('textarea', { rows: 5, placeholder: 'What worked? What didn’t? What would you change next time?' });
  const choices = h('div', { class: 'rating-choices' }, RATINGS.map((x) => {
    const b = h('button', {
      type: 'button', class: 'rating',
      onclick: () => {
        rating = rating === x.key ? null : x.key;
        choices.querySelectorAll('.rating').forEach((el) => el.classList.remove('on'));
        if (rating) b.classList.add('on');
      },
    }, h('span', { class: 'rating-emoji' }, x.emoji), x.label);
    return b;
  }));

  async function save() {
    const text = note.value.trim();
    if (!rating && !text) { toast('Pick how it went, or write a note'); return; }
    const fresh = recipeById(r.id);
    const review = { id: newId(), date: date.value || iso(new Date()), rating, note: text };
    await saveRecipe({ ...fresh, reviews: [...(fresh.reviews || []), review] });
    store.rerender();
    toast('Review saved');
    replaceSheet(recipeView(recipeById(r.id)));
  }

  return h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); save(); } },
    h('p', { class: 'muted' }, 'Review'),
    h('h2', {}, r.name),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'How did it go?'), choices),
    h('label', {}, 'Notes', note),
    h('label', {}, 'Date eaten', date),
    h('div', { class: 'actions sticky' },
      h('button', { type: 'button', class: 'btn', onclick: () => replaceSheet(recipeView(recipeById(r.id))) }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn primary' }, 'Save review')));
}

export function openPhoto(url) {
  openSheet(h('div', { class: 'photo-full', onclick: () => closeSheet() },
    h('img', { src: url, alt: 'Recipe photo' }),
    h('span', { class: 'photo-close' }, '✕')), { full: true });
}

// ---- Add / edit form ----
export function recipeForm(existing) {
  const r = existing
    ? { ...existing, meals: [...existing.meals], tags: [...existing.tags] }
    : { id: newId(), name: '', meals: [], tags: [], ingredients: [], method: '', photo: null, ingredientsPhoto: null };
  const recipePhoto = photoField(r.photo, 'Recipe photo');
  const ingPhoto = photoField(r.ingredientsPhoto || null, 'Ingredients photo');

  const name = h('input', { type: 'text', value: r.name, placeholder: 'e.g. Chilli con carne', autocomplete: 'off' });

  const toggles = (defs, arr) => h('div', { class: 'chips' }, defs.map((d) => {
    const b = h('button', {
      type: 'button',
      class: 'chip' + (arr.includes(d.key) ? ' on' : ''),
      onclick: () => {
        const i = arr.indexOf(d.key);
        if (i >= 0) arr.splice(i, 1); else arr.push(d.key);
        b.classList.toggle('on', arr.includes(d.key));
      },
    }, d.label);
    return b;
  }));

  const ingredients = h('textarea', {
    rows: 6, value: r.ingredients.join('\n'),
    placeholder: 'One per line, e.g.\n500g mince\n1 onion\n1 tin chopped tomatoes',
  });
  const method = h('textarea', { rows: 6, value: r.method, placeholder: 'Optional. You can just add a photo instead.' });

  async function save() {
    const n = name.value.trim();
    if (!n) { toast('Give it a name'); name.focus(); return; }
    Object.assign(r, {
      name: n,
      ingredients: ingredients.value.split('\n').map((s) => s.trim()).filter(Boolean),
      method: method.value.trim(),
      photo: recipePhoto.get(),
      ingredientsPhoto: ingPhoto.get(),
    });
    await saveRecipe(r);
    store.rerender();
    closeSheet();
    toast('Saved');
  }

  return h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); save(); } },
    h('h2', {}, existing ? 'Edit recipe' : 'New recipe'),
    h('label', {}, 'Name', name),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Good for'), toggles(MEALS, r.meals)),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Tags'), toggles(TAGS, r.tags)),
    h('div', { class: 'field' },
      h('span', { class: 'label' }, 'Ingredients'),
      h('span', { class: 'hint' }, 'Type them one per line (they go straight onto the shopping list), or just snap a photo of them.'),
      ingredients,
      ingPhoto.el),
    h('div', { class: 'field' },
      h('span', { class: 'label' }, 'Recipe photo'),
      recipePhoto.el),
    h('label', {}, 'Method', method),
    h('div', { class: 'actions sticky' },
      h('button', { type: 'button', class: 'btn', onclick: () => closeSheet() }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn primary' }, 'Save')),
  );
}

/** A photo picker (camera or gallery) with preview. Returns { el, get() }. */
function photoField(initial, altText) {
  let photo = initial;
  let previewUrl;
  const preview = h('div', { class: 'photo-edit' });
  const draw = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = photo ? URL.createObjectURL(photo) : null;
    preview.replaceChildren(
      photo ? h('img', { class: 'photo', src: previewUrl, alt: altText }) : null,
      photo ? h('button', { type: 'button', class: 'btn small', onclick: () => { photo = null; draw(); } }, 'Remove photo') : null,
    );
  };
  async function onFile(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      photo = await shrinkImage(f);
      draw();
    } catch {
      toast('Could not read that photo');
    }
  }
  const cam = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: onFile });
  const gal = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: onFile });
  draw();
  const el = h('div', {},
    preview,
    h('div', { class: 'row-btns' },
      h('button', { type: 'button', class: 'btn small', onclick: () => cam.click() }, '📷 Take photo'),
      h('button', { type: 'button', class: 'btn small', onclick: () => gal.click() }, '🖼️ From gallery')),
    cam, gal);
  return { el, get: () => photo };
}

/** Shrink a camera photo to ~1280px JPEG so storage stays small. */
async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const max = 1280;
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.8));
    if (!blob) throw new Error('encode failed');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---- Backup ----
function openBackupMenu() {
  const fileInput = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true,
    onchange: async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        await importBackup(f);
      } catch (err) {
        toast('Import failed: ' + err.message);
      }
    },
  });
  openSheet(h('div', {},
    h('h2', {}, 'Backup'),
    h('p', { class: 'muted' }, 'Your recipes and plans are saved only on this phone. Export a backup now and then, and keep it somewhere safe (e.g. Google Drive).'),
    h('div', { class: 'stack' },
      h('button', { class: 'btn primary', onclick: exportBackup }, '⬇️ Export backup'),
      h('button', { class: 'btn', onclick: () => fileInput.click() }, '⬆️ Import backup'),
      fileInput)));
}

const blobToDataUrl = (blob) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(fr.result);
  fr.onerror = () => rej(fr.error);
  fr.readAsDataURL(blob);
});

function dataUrlToBlob(u) {
  const [head, b64] = u.split(',');
  const mime = (head.match(/:(.*?);/) || [])[1] || 'image/jpeg';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

async function exportBackup() {
  const data = {
    app: 'meal-plan',
    version: 1,
    exported: new Date().toISOString(),
    recipes: await Promise.all(store.recipes.map(async (r) => ({
      ...r,
      photo: r.photo ? await blobToDataUrl(r.photo) : null,
      ingredientsPhoto: r.ingredientsPhoto ? await blobToDataUrl(r.ingredientsPhoto) : null,
    }))),
    plan: await getAll('plan'),
    shopping: await getAll('shopping'),
    settings: await getAll('settings'),
  };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `meal-plan-backup-${iso(new Date())}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  toast('Backup downloaded');
}

async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'meal-plan' || !Array.isArray(data.recipes)) throw new Error('not a meal plan backup');
  if (!confirm(`Replace everything on this phone with this backup (${data.recipes.length} recipes)?`)) return;
  await replaceAll({
    recipes: data.recipes.map((r) => ({
      ...r,
      photo: r.photo ? dataUrlToBlob(r.photo) : null,
      ingredientsPhoto: r.ingredientsPhoto ? dataUrlToBlob(r.ingredientsPhoto) : null,
    })),
    plan: data.plan,
    shopping: data.shopping,
    settings: data.settings,
  });
  await loadRecipes();
  store.showWeekend = await getSetting('showWeekend', false);
  closeSheet();
  store.rerender();
  toast('Backup restored');
}
