import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages 주소가 https://<계정>.github.io/<저장소>/ 이므로 base 를 저장소 이름으로 둡니다.
// 자체 도메인을 쓰면 VITE_BASE=/ 로 바꾸세요.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/Rogari-Digital-Alumni-Directory/',
  plugins: [react(), tailwindcss()],
})
