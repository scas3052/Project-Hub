import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub project pages are served from /<repo-name>/, so the build gets that path through BASE_PATH.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
});
