import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const rustServer = process.env.ARTISAN_SERVER ?? 'http://127.0.0.1:3000'

export default defineConfig({
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  server: {
    proxy: {
      '/api': rustServer,
      '/assets': rustServer,
      '/media': rustServer,
      '/covers': rustServer,
      '/fonts': rustServer,
    },
  },
})
