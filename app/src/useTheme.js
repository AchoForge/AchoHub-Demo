import { useSyncExternalStore } from 'react';
import { themeController } from './theme.js';
export function useTheme() {
  const controller = themeController();
  const preference = useSyncExternalStore(controller.subscribe, controller.getPreference);
  const theme = useSyncExternalStore(controller.subscribe, controller.getTheme);
  return {
    preference,
    theme,
    setPreference: controller.setPreference
  };
}
export const useIsGremio = () => useTheme().theme === 'gremio';
