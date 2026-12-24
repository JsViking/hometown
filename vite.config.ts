import { defineConfig } from 'vite';

// relative paths let the build run from any folder, including /hometown/ on GitHub Pages
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 1500 } });
