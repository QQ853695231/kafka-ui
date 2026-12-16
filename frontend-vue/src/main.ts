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
      const message =
        (error as { message?: string }).message || 'Request failed';
      ElMessage.error(message);
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      const message =
        (error as { message?: string }).message || 'Request failed';
      ElMessage.error(message);
    },
  }),
});

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.use(VueQueryPlugin, { queryClient });
app.use(i18n);
app.use(ElementPlus, { size: 'small', zIndex: 3000 });
initTheme();
app.mount('#app');
