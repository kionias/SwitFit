import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const server = 'http://localhost:8787'

export default defineConfig({
  plugins: [react()],
  // The room server only accepts its own origin, so the proxy presents itself as one.
  server: { proxy: { '/socket': { target: server, ws: true, changeOrigin: true, headers: { origin: server } } } },
})
