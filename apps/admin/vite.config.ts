import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// SoulPlay 后台：正式地址 https://soulframe.com.ai/play/admin/
// 开发时 /api 转发给本机接口服务（apps/api，端口 8797）
export default defineConfig({
  base: '/play/admin/',
  plugins: [react()],
  server: {
    port: 5183,
    proxy: { '/api': { target: 'http://127.0.0.1:8797', changeOrigin: false } },
  },
});
