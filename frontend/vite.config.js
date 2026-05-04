import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Group large third-party libs into named vendor chunks so the app code chunk
// stays small and the vendor chunks can be cached across deploys (their hashes
// only change when the underlying lib changes, not when our code changes).
const manualChunks = (id) => {
  if (!id.includes('node_modules')) return
  if (id.includes('node_modules/react/') ||
      id.includes('node_modules/react-dom/') ||
      id.includes('node_modules/react-router-dom/') ||
      id.includes('node_modules/react-router/')) {
    return 'react-vendor'
  }
  if (id.includes('node_modules/antd/') ||
      id.includes('node_modules/@ant-design/') ||
      id.includes('node_modules/rc-') ||
      id.includes('node_modules/@rc-component/')) {
    return 'antd-vendor'
  }
  if (id.includes('node_modules/firebase/') ||
      id.includes('node_modules/@firebase/')) {
    return 'firebase-vendor'
  }
}

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    exclude: [
    'node_modules/**',
    'dist/**',
    'tests/**',
    'playwright-report/**',
    'test-results/**',
  ],
  },
})