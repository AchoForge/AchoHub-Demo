import { useState } from 'react';
export const VIEW_KEYS = {
  discovery: 'achohub.discovery.view',
  opportunities: 'achohub.opportunities.view'
};
export function readView(storage, key) {
  try {
    return storage?.getItem(key) === 'table' ? 'table' : 'board';
  } catch {
    return 'board';
  }
}
export function writeView(storage, key, value) {
  try {
    storage.setItem(key, value === 'table' ? 'table' : 'board');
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
export function useStoredView(key) {
  const [view, setView] = useState(() => readView(browserStorage(), key));
  const choose = value => {
    setView(value);
    writeView(browserStorage(), key, value);
  };
  return [view, choose];
}
