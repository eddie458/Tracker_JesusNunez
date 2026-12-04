import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { mockApi } from './mock/api.js';

// `npm run dev` proxies /api to the PHP backend so the session cookie is same-origin.
// `npm run dev:mock` answers /api from the fictional in-memory data in mock/api.js instead,
// for screenshot tests and front-end work without the backend.
export default defineConfig(({ mode }) => {
  const mock = mode === 'mock';
  return {
    plugins: [react(), mock && mockApi()],
    // Its own dependency cache lets the mock server run beside the normal dev server.
    cacheDir: mock ? 'node_modules/.vite-mock' : undefined,
    server: {
      proxy: mock ? undefined : {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: false,
        },
      },
    },
    build: {
      outDir: 'dist',
    },
  };
});
