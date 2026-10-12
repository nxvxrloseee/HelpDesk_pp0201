import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Запросы /api уходят на Go-сервер (появится на неделе 3), браузер видит один адрес — CORS не нужен.
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
