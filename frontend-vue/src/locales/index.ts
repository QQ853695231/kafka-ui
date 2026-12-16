import { createI18n } from 'vue-i18n';
import zhCN from './zh-CN';
import en from './en';
import type { AppLocale } from '@/stores/settings';

export type MessageSchema = typeof en;

const storageKey = 'vueui.locale';

function initialLocale(): AppLocale {
  return (localStorage.getItem(storageKey) as AppLocale) || 'zh-CN';
}

export const i18n = createI18n({
  legacy: false,
  locale: initialLocale(),
  fallbackLocale: 'en',
  messages: {
    'zh-CN': zhCN,
    en,
  },
});

export function applyLocale(locale: AppLocale) {
  (i18n.global.locale as unknown as { value: AppLocale }).value = locale;
  document.documentElement.setAttribute('lang', locale === 'zh-CN' ? 'zh-CN' : 'en');
}
