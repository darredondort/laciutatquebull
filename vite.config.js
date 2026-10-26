import { sveltekit } from '@sveltejs/kit/vite';

export default {
  plugins: [sveltekit()],
  define: {
    global: 'globalThis'
  },
  optimizeDeps: {
    include: ['maplibre-gl']
  }
};