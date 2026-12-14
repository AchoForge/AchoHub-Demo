import { useSyncExternalStore } from 'react';
export const ALINA_LAUNCHER_KEY = 'achohub.alina.launcher';
export const ALINA_LAUNCHERS = ['visual', 'compact'];
export const DEFAULT_ALINA_LAUNCHER = 'visual';
export function readLauncher(storage) {
  try {
    const value = storage?.getItem(ALINA_LAUNCHER_KEY);
    return ALINA_LAUNCHERS.includes(value) ? value : DEFAULT_ALINA_LAUNCHER;
  } catch {
    return DEFAULT_ALINA_LAUNCHER;
  }
}
export function writeLauncher(storage, value) {
  try {
    storage.setItem(ALINA_LAUNCHER_KEY, ALINA_LAUNCHERS.includes(value) ? value : DEFAULT_ALINA_LAUNCHER);
    return true;
  } catch {
    return false;
  }
}
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const listeners = new Set();
let current = null;
const subscribe = listener => {
  listeners.add(listener);
  const onStorage = event => {
    if (event.key === null || event.key === ALINA_LAUNCHER_KEY) {
      current = readLauncher(browserStorage());
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
};
const getSnapshot = () => {
  if (current === null) current = readLauncher(browserStorage());
  return current;
};
export function useAlinaLauncher() {
  const launcher = useSyncExternalStore(subscribe, getSnapshot);
  const setLauncher = value => {
    current = ALINA_LAUNCHERS.includes(value) ? value : DEFAULT_ALINA_LAUNCHER;
    const saved = writeLauncher(browserStorage(), current);
    for (const listener of listeners) listener();
    return saved;
  };
  return [launcher, setLauncher];
}
