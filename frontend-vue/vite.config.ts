import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'node:path';
import AutoImport from 'unplugin-auto-import/vite';
import Components from 'unplugin-vue-components/vite';
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers';

export default defineConfig(({ mode }) => {
  const isDevMode = mode === 'development';
  const backend = process.env.VITE_DEV_PROXY || 'http://localhost:8080';

  return {
    base: isDevMode ? '/' : '',
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, 'src'),
      },
    },
    build: {
      outDir: 'build/vite/static',
      assetsDir: 'assets',
      sourcemap: false,
    },
    server: {
      port: 3001,
      proxy: {
        '/api': { target: backend, changeOrigin: true, secure: false },
        '/login': { target: backend, changeOrigin: true, secure: false },
        '/logout': { target: backend, changeOrigin: true, secure: false },
        '/actuator': { target: backend, changeOrigin: true, secure: false },
      },
    },
    css: {
      preprocessorOptions: {
        scss: { api: 'modern-compiler' },
      },
    },
    plugins: [
      vue(),
      AutoImport({
        resolvers: [ElementPlusResolver()],
        dts: 'auto-imports.d.ts',
      }),
      Components({
        resolvers: [ElementPlusResolver()],
        dts: 'components.d.ts',
      }),
    ],
  };
});