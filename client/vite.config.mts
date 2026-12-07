import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'build',
    emptyOutDir: true,
  },
  server: {
    allowedHosts: process.env.FREECODE_PREVIEW_HOST ? [process.env.FREECODE_PREVIEW_HOST] : [],
    proxy: {
      '/api-server': {
        target: `http://127.0.0.1:${process.env.API_PORT || 5000}`,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api-server/, ''),
      },
    },
  },
});
