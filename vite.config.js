import { defineConfig } from 'vite';

export default defineConfig({
  // Root directory
  root: './',
  
  // Build output directory
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: './index.html',
        submit: './submit.html'
      }
    }
  },
  
  // Development server settings
  server: {
    port: 3000,
    open: true
  }
});