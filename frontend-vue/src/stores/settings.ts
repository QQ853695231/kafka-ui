import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { applyLocale } from '@/locales';

const THEME_KEY = 'vueui.theme-mode';
const TIMEZONE_KEY = 'vueui.timezone';
const LOCALE_KEY = 'vueui.locale';
const SIZE_KEY = 'vueui.component-size';

export type ThemeMode = 'light' | 'dark';
export type AppLocale = 'zh-CN' | 'en';
export type ComponentSize = 'large' | 'default' | 'small';

export const useSettingsStore = defineStore('settings', () => {
  const themeMode = ref<ThemeMode>(
    (localStorage.getItem(THEME_KEY) as ThemeMode) || 'light'
  );
  const timezone = ref<string>(localStorage.getItem(TIMEZONE_KEY) || '');
  const locale = ref<AppLocale>(
    (localStorage.getItem(LOCALE_KEY) as AppLocale) || 'zh-CN'
  );
  const componentSize = ref<ComponentSize>(
    (localStorage.getItem(SIZE_KEY) as ComponentSize) || 'default'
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

  watch(componentSize, (value) => {
    localStorage.setItem(SIZE_KEY, value);
  }, { immediate: true });

  function setLocale(value: AppLocale) {
    locale.value = value;
  }

  function setComponentSize(value: ComponentSize) {
    componentSize.value = value;
  }

  function toggleTheme() {
    themeMode.value = themeMode.value === 'dark' ? 'light' : 'dark';
  }

  return { themeMode, timezone, locale, componentSize, setLocale, setComponentSize, toggleTheme };
});

export function initTheme() {
  useSettingsStore();
}
