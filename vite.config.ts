import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { localServer } from './scripts/local-server'
import { previewPages } from './scripts/preview-pages'

const isTest = process.env.VITEST !== undefined

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    previewPages(),
    ...(isTest ? [] : [localServer(process.env.VR_ENV_FILE)]),
  ],
  // Only VITE_ values may ever reach the browser. Never widen this (DEC-001).
  envPrefix: 'VITE_',
  server: { host: 'localhost', port: 5173 },
  preview: { host: 'localhost', port: 4173 },
  test: { environment: 'node', include: ['tests/**/*.test.{ts,tsx}'] },
})
