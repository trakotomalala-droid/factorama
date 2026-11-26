import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' : l'application fonctionne sur GitHub Pages (sous-dossier /factorama/) comme en local.
export default defineConfig({
  plugins: [react()],
  base: './',
});
