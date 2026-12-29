import { defineConfig } from 'vite'

export default defineConfig({
  // The simulation is built to ../build/sim.wasm.
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2024', outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
})
