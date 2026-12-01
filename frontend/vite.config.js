import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// В режиме разработки запросы /api/... пересылаются на Flask (порт 5000).
// Для браузера это один адрес, поэтому cookie сессии работает и CORS не нужен.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:5000' },
  },
})
