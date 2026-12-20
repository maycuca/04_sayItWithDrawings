import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: '/sayItWithDrawings/',
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/sayItWithDrawings/api': {
        target: 'http://localhost:8083',
        changeOrigin: true,
      },
      '/sayItWithDrawings/ws': {
        target: 'ws://localhost:8083',
        ws: true,
      },
    },
  },
});
