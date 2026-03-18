/**
 * storage.js — LocalStorage helpers
 * Manages: recent searches, favourites, last weather, preferences
 */

const KEYS = {
  HISTORY:  'stratos_history',
  FAVS:     'stratos_favs',
  LAST:     'stratos_last_weather',
  PREFS:    'stratos_prefs',
};

// ─── History ──────────────────────────────────────

/** @returns {string[]} */
export function getHistory() {
  try { return JSON.parse(localStorage.getItem(KEYS.HISTORY)) || []; }
  catch { return []; }
}

/** @param {string} city */
export function pushHistory(city) {
  const arr = getHistory().filter(c => c.toLowerCase() !== city.toLowerCase());
  arr.unshift(city);
  try { localStorage.setItem(KEYS.HISTORY, JSON.stringify(arr.slice(0, 10))); } catch {}
}

/** @param {string} city */
export function removeHistory(city) {
  const arr = getHistory().filter(c => c !== city);
  try { localStorage.setItem(KEYS.HISTORY, JSON.stringify(arr)); } catch {}
}

export function clearHistory() {
  try { localStorage.removeItem(KEYS.HISTORY); } catch {}
}

// ─── Favourites ───────────────────────────────────

/** @returns {{ city:string, temp:number, condition:string }[]} */
export function getFavourites() {
  try { return JSON.parse(localStorage.getItem(KEYS.FAVS)) || []; }
  catch { return []; }
}

/** @param {{ city:string, temp:number, condition:string }} entry */
export function addFavourite(entry) {
  const arr = getFavourites();
  if (arr.find(f => f.city.toLowerCase() === entry.city.toLowerCase())) return;
  arr.unshift(entry);
  try { localStorage.setItem(KEYS.FAVS, JSON.stringify(arr.slice(0, 12))); } catch {}
}

/** @param {string} city */
export function removeFavourite(city) {
  const arr = getFavourites().filter(f => f.city.toLowerCase() !== city.toLowerCase());
  try { localStorage.setItem(KEYS.FAVS, JSON.stringify(arr)); } catch {}
}

/** @param {string} city */
export function isFavourite(city) {
  return getFavourites().some(f => f.city.toLowerCase() === city.toLowerCase());
}

// ─── Last weather (offline cache) ─────────────────

/** @param {object} data */
export function saveLastWeather(data) {
  try { localStorage.setItem(KEYS.LAST, JSON.stringify(data)); } catch {}
}

/** @returns {object|null} */
export function getLastWeather() {
  try { return JSON.parse(localStorage.getItem(KEYS.LAST)); }
  catch { return null; }
}

// ─── Preferences ──────────────────────────────────

const DEFAULT_PREFS = { units: 'metric', theme: 'dark', mapLayer: 'temp_new' };

export function getPrefs() {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEYS.PREFS)) }; }
  catch { return { ...DEFAULT_PREFS }; }
}

/** @param {Partial<typeof DEFAULT_PREFS>} patch */
export function savePrefs(patch) {
  const p = { ...getPrefs(), ...patch };
  try { localStorage.setItem(KEYS.PREFS, JSON.stringify(p)); } catch {}
  return p;
}
