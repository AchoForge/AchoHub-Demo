export const THEME_STORAGE_KEY = 'achohub.theme';
export const THEME_PREFERENCES = ['light', 'dark', 'auto', 'gremio'];
export const DEFAULT_THEME_PREFERENCE = 'auto';
export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';
export function normalizePreference(value) {
  return THEME_PREFERENCES.includes(value) ? value : DEFAULT_THEME_PREFERENCE;
}
export function readPreference(storage) {
  try {
    return normalizePreference(storage?.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
}
export function writePreference(storage, preference) {
  try {
    storage.setItem(THEME_STORAGE_KEY, normalizePreference(preference));
    return true;
  } catch {
    return false;
  }
}
export function resolveTheme(preference, systemDark) {
  const pref = normalizePreference(preference);
  if (pref === 'auto') return systemDark ? 'dark' : 'light';
  return pref;
}
export function createThemeController({
  storage,
  matchMedia,
  root,
  events
}) {
  const media = typeof matchMedia === 'function' ? matchMedia(DARK_SCHEME_QUERY) : null;
  const listeners = new Set();
  let preference = readPreference(storage);
  let started = false;
  const systemDark = () => Boolean(media?.matches);
  const theme = () => resolveTheme(preference, systemDark());
  const apply = () => {
    const next = theme();
    if (root.getAttribute('data-theme') !== next) root.setAttribute('data-theme', next);
    for (const listener of listeners) listener();
  };
  const onSystemChange = () => apply();
  const onStorage = event => {
    if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;
    preference = readPreference(storage);
    apply();
  };
  return {
    getPreference: () => preference,
    getTheme: theme,
    setPreference(value) {
      preference = normalizePreference(value);
      const saved = writePreference(storage, preference);
      apply();
      return saved;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      if (started) return;
      started = true;
      if (media?.addEventListener) media.addEventListener('change', onSystemChange);else media?.addListener?.(onSystemChange);
      events?.addEventListener?.('storage', onStorage);
      apply();
    },
    stop() {
      if (!started) return;
      started = false;
      if (media?.removeEventListener) media.removeEventListener('change', onSystemChange);else media?.removeListener?.(onSystemChange);
      events?.removeEventListener?.('storage', onStorage);
    }
  };
}
let browserController = null;
function safeLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
export function themeController() {
  if (!browserController) {
    browserController = createThemeController({
      storage: safeLocalStorage(),
      matchMedia: window.matchMedia?.bind(window),
      root: document.documentElement,
      events: window
    });
    browserController.start();
  }
  return browserController;
}
