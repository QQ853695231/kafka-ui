import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

const THEME_KEY = 'vueui.theme-mode';
const TIMEZONE_KEY = 'vueui.timezone';

export type ThemeMode = 'light' | 'dark';

export const useSettingsStore = defineStore('settings', () => {
  const themeMode = ref<ThemeMode>(
    (localStorage.getItem(THEME_KEY) as ThemeMode) || 'light'
  );
  const timezone = ref<string>(localStorage.getItem(TIMEZONE_KEY) || '');

  watch(themeMode, (mode) => {
    localStorage.setItem(THEME_KEY, mode);
    document.documentElement.classList.toggle('dark', mode === 'dark');
  }, { immediate: true });

  watch(timezone, (tz) => {
    if (tz) {
      localStorage.setItem(TIMEZONE_KEY, tz);
    } else {
      localStorage.removeItem(TIMEZONE_KEY);
    }
  });

  function toggleTheme() {
    themeMode.value = themeMode.value === 'dark' ? 'light' : 'dark';
  }

  return { themeMode, timezone, toggleTheme };
});

export function initTheme() {
  useSettingsStore();
}
