import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { applyLocale } from '@/locales';

const THEME_KEY = 'vueui.theme-mode';
const TIMEZONE_KEY = 'vueui.timezone';
const LOCALE_KEY = 'vueui.locale';

export type ThemeMode = 'light' | 'dark';
export type AppLocale = 'zh-CN' | 'en';

export const useSettingsStore = defineStore('settings', () => {
  const themeMode = ref<ThemeMode>(
    (localStorage.getItem(THEME_KEY) as ThemeMode) || 'light'
  );
  const timezone = ref<string>(localStorage.getItem(TIMEZONE_KEY) || '');
  const locale = ref<AppLocale>(
    (localStorage.getItem(LOCALE_KEY) as AppLocale) || 'zh-CN'
  );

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

  watch(locale, (value) => {
    localStorage.setItem(LOCALE_KEY, value);
    applyLocale(value);
  }, { immediate: true });

  function setLocale(value: AppLocale) {
    locale.value = value;
  }

  function toggleTheme() {
    themeMode.value = themeMode.value === 'dark' ? 'light' : 'dark';
  }

  return { themeMode, timezone, locale, setLocale, toggleTheme };
});

export function initTheme() {
  useSettingsStore();
}
