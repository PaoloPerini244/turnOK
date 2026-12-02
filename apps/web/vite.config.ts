import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    // En desarrollo, /api va a la API local (en producción lo hace la Pages Function).
    proxy: { '/api': 'http://localhost:3100' },
  },
});
