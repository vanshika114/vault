import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // vault-sync has its own Vitest setup.
  test: { include: ['src/**/*.test.js'] },
})
