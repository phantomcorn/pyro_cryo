import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const merchant = `http://localhost:${process.env.MERCHANT_PORT ?? 4000}`

// The browser only ever talks to the merchant server (/merchant/*), never to pyro_cryo directly.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/merchant': { target: merchant, rewrite: (p) => p.replace(/^\/merchant/, '') },
    },
  },
})
