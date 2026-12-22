/* 홈 화면 앱(PWA)용 서비스 워커. 빌드할 때 vite.config.ts 가 아래 두 값을 채워 sw.js 로 내보내요.
 * 저장하는 것: 화면 껍데기(index.html), 빌드된 JS·CSS, 아이콘, 글꼴. 모두 공개된 파일이에요.
 * 저장하지 않는 것: Supabase 로 오가는 모든 것(로그인, 명부, 글, 사진). 이 요청은 건드리지 않고 그대로 보내요. */
const VERSION = '__VERSION__'
const PRECACHE = ['__PRECACHE__']
const SHELL = `shell-${VERSION}`
const FONTS = 'fonts-v1'
const scope = new URL(self.registration.scope)
const INDEX = scope.href

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE.map((p) => new Request(new URL(p, scope).href, p === './' ? { cache: 'reload' } : {})))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // 글꼴(Google Fonts)은 공개 파일이라 한 번 받으면 저장해 둬요.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async (c) => {
      const hit = await c.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok || res.type === 'opaque') c.put(req, res.clone())
      return res
    }))
    return
  }

  // 다른 주소(Supabase 등)는 손대지 않아요. 개인 정보는 기기에 따로 저장되지 않아요.
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return

  // 화면 이동: 브라우저가 잠시 갖고 있는 예전 화면 대신 항상 서버에 새 버전을 물어보고, 인터넷이 끊겼을 때만 저장해 둔 화면을 보여 줘요.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req, { cache: 'no-cache' }).catch(async () => (await caches.match(INDEX)) ?? Response.error()))
    return
  }

  // 빌드된 파일과 아이콘: 저장해 둔 것을 먼저 써요.
  e.respondWith(caches.match(req).then((hit) => hit ?? fetch(req)))
})

// 알림: 서버가 보낸 암호화된 알림을 받아 보여 주고, 누르면 해당 화면을 열어요.
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { body: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.title || '인공지능학과 동문', {
    body: d.body || '',
    icon: new URL('icons/icon-192.png', scope).href,
    badge: new URL('icons/icon-192.png', scope).href,
    tag: d.tag,
    data: { url: d.url || '#/' },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const target = INDEX + String(e.notification.data?.url || '').replace(/^\.?\/?/, '')
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const win = wins.find((w) => w.url.startsWith(INDEX))
    if (win) {
      await win.focus()
      try { await win.navigate(target); return } catch { /* 아래에서 새로 열어요 */ }
    }
    await self.clients.openWindow(target)
  })())
})
