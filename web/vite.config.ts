import { defineConfig } from 'vite'

export default defineConfig({
  // The simulation is built to ../build/sim.wasm.
  server: { fs: { allow: ['..'] } },
  // `mise run serve`, reached through `tailscale serve`.
  preview: { host: '127.0.0.1', port: 4320, strictPort: true, allowedHosts: ['.ts.net'] },
  build: { target: 'es2024', outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
})
