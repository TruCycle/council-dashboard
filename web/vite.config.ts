import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { dataNotFound } from './devServer'

export default defineConfig({
  // dataNotFound: an unknown /data/ path is a 404, not index.html (review M7).
  plugins: [react(), dataNotFound()],
})
