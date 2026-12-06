import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Vitest configuration. Component tests run in jsdom; pure logic tests
  // also work in jsdom, so a single environment is used.
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.test.{ts,tsx}', 'supabase/functions/**/*.test.ts'],
    exclude: ['node_modules/**', 'e2e/**', 'dist/**'],
  },
})
