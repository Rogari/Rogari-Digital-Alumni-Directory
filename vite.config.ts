import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 빌드 결과물 목록을 넣어 서비스 워커(sw.js)를 만들어요. 배포할 때마다 버전이 바뀌어 예전 저장분은 지워져요.
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      const precache = ['./', ...files, 'manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png']
      const version = createHash('sha256').update(files.sort().join('|')).digest('hex').slice(0, 12)
      const src = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
        .replace('__VERSION__', version)
        .replace("['__PRECACHE__']", JSON.stringify([...new Set(precache)]))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src })
    },
  }
}

// GitHub Pages 주소가 https://<계정>.github.io/<저장소>/ 이므로 base 를 저장소 이름으로 둡니다.
// 자체 도메인을 쓰면 VITE_BASE=/ 로 바꾸세요.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/Rogari-Digital-Alumni-Directory/',
  plugins: [react(), tailwindcss(), serviceWorker()],
})
