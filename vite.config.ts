import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the built app also works from a sub-path (preview hosting, Firebase Hosting, Vercel).
export default defineConfig({
  plugins: [react()],
  base: './',
})
