# Meal Plan

A simple weekly meal planner for your phone. Plan breakfast, lunch and dinner for Mon–Fri (weekend optional) from your own recipe bank, then get a shopping list.

Plain HTML/CSS/JS. No framework and no build step. Everything is saved on the phone (IndexedDB) and works offline.

## Using it
- **Week**: tap a box to choose a meal. Type a new name (e.g. "Banana") to add it to your recipes on the spot. Recipes tagged **Batch** offer to fill more days, and they only go on the shopping list once.
- **Recipes**: add a name, what it's good for (Breakfast/Lunch/Dinner), tags (Easy/Batch/One-off), ingredients (one per line), a photo and/or the method.
- **Shopping**: built from the week you're viewing. Tick things off as you shop, add extras, and Share/Copy the list.
- **Backup**: Recipes → ⋮ → Export backup. Your data lives only on your phone, so export now and then.

## Install on Android
Open the site's address (https) in your browser, then:
- **Brave**: ⋮ → *Install app* (or *Add to Home screen*)
- **Firefox**: ⋮ → *Add app to Home screen*

⚠️ Don't use a private tab. If Brave is set to clear site data on exit, add an exception for this site, or your recipes will be wiped.

## Run on a computer
```
python -m http.server 8000
```
Then open http://localhost:8000.

## Files
- `index.html`, `styles.css`: page and styling
- `js/app.js`: startup, tabs, starter recipes
- `js/week.js`, `js/recipes.js`, `js/shopping.js`: one file per tab
- `js/db.js`: on-device storage; `js/ui.js`: helpers
- `sw.js`: offline support. If you add a new file, add it to the `ASSETS` list.
