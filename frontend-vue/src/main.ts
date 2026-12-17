import { createApp } from 'vue';
import { ElMessage } from 'element-plus';
import { createPinia } from 'pinia';
import {
  VueQueryPlugin,
  QueryClient,
  QueryCache,
  MutationCache,
} from '@tanstack/vue-query';
import ElementPlus from 'element-plus';
import { i18n } from './locales';
import 'element-plus/dist/index.css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import App from './App.vue';
import { router } from './router';
import { initTheme } from './stores/settings';
import './styles/index.scss';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
  queryCache: new QueryCache({
    onError: (error) => {
      void describeError(error).then((message) => ElMessage.error(message));
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      void describeError(error).then((message) => ElMessage.error(message));
    },
  }),
});

// the generated API client throws the raw Response on non-2xx; surface the
// backend's readable message ({code, message, fieldsErrors}) instead of a
// generic "Request failed"
async function describeError(error: unknown): Promise<string> {
  if (error instanceof Response) {
    try {
      const body = (await error.json()) as {
        message?: string;
        error?: string;
        fieldsErrors?: { fieldName?: string; restrictions?: string[] }[];
      };
      const parts = [body?.message || body?.error];
      if (body?.fieldsErrors?.length) {
        parts.push(
          body.fieldsErrors
            .map((f) => `${f.fieldName}${f.restrictions?.length ? ` (${f.restrictions.join(', ')})` : ''}`)
            .join('; ')
        );
      }
      const readable = parts.filter(Boolean).join(': ');
      return readable || `HTTP ${error.status}`;
    } catch {
      return `HTTP ${error.status}`;
    }
  }
  const message = (error as { message?: string }).message;
  return message || 'Request failed';
}

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.use(VueQueryPlugin, { queryClient });
app.use(i18n);
app.use(ElementPlus, { size: 'small', zIndex: 3000 });
initTheme();
app.mount('#app');
