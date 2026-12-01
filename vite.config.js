import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En développement, l'API est servie par le serveur local FACTORAMA (npm start, port 8080).
export default defineConfig({
  plugins: [react()],
  base: './',
  server: { proxy: { '/api': 'http://localhost:8080' } },
  build: { chunkSizeWarningLimit: 900 },
});
