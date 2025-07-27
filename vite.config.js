import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import * as cartographerPlugin from '@replit/vite-plugin-cartographer';
import * as runtimeErrorModalPlugin from '@replit/vite-plugin-runtime-error-modal';
import * as shadcnTanstackThemePlugin from '@replit/vite-plugin-shadcn-theme-json';

const __filename = fileURLToPath(import.meta.url);

const __dirname = path.dirname(__filename);

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // cartographerPlugin.default(),
    runtimeErrorModalPlugin.default(),
    shadcnTanstackThemePlugin.default(),
  ],
  server: {
    host: '0.0.0.0',
    hmr: {
      clientPort: 443,
    },
  },
  root: './client',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './client/src'),
      '@shared': path.resolve(__dirname, './shared'),
      '@assets': path.resolve(__dirname, './attached_assets'),
    },
  },
});
