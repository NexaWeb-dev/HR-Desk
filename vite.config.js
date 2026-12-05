import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 900, // the Excel library is ~860 kB and only loads when a report is downloaded
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'charts';
          if (id.includes('node_modules/xlsx-js-style')) return 'xlsx';
          if (id.includes('node_modules/@supabase')) return 'supabase';
          return undefined;
        }
      }
    }
  },
  test: { environment: 'node' }
});
