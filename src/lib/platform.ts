import { useSyncExternalStore } from 'react'

// 지금 보고 있는 기기와 브라우저를 알아내 설치 안내를 맞춰 보여 줘요.
export type InApp = 'kakao' | 'naver' | 'instagram' | 'facebook' | 'line' | 'band' | 'other'
export type Platform = {
  os: 'ios' | 'ipados' | 'android' | 'mac' | 'other'
  browser: 'safari' | 'chrome' | 'samsung' | 'edge' | 'firefox' | 'other'
  inApp: InApp | null
  safariMajor: number // Safari 버전 (모르면 0). 26부터 메뉴 모양이 바뀌었어요
  standalone: boolean // 이미 홈 화면 앱으로 열었는지
}

const INAPP: [RegExp, InApp][] = [
  [/KAKAOTALK/i, 'kakao'],
  [/NAVER\(inapp|NAVER\//i, 'naver'],
  [/Instagram/i, 'instagram'],
  [/FBAN|FBAV|FB_IAB/i, 'facebook'],
  [/\bLine\//i, 'line'],
  [/BAND\//i, 'band'],
  [/DaumApps|everytimeApp|; wv\)/i, 'other'],
]

export function detectPlatform(ua = navigator.userAgent): Platform {
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  const os: Platform['os'] = /iPad/.test(ua) || touchMac ? 'ipados' : /iPhone|iPod/.test(ua) ? 'ios' : /Android/i.test(ua) ? 'android' : /Macintosh/.test(ua) ? 'mac' : 'other'
  const browser: Platform['browser'] =
    /CriOS/.test(ua) ? 'chrome'
      : /FxiOS|Firefox/.test(ua) ? 'firefox'
        : /EdgiOS|Edg\//.test(ua) ? 'edge'
          : /SamsungBrowser/.test(ua) ? 'samsung'
            : /Chrome\//.test(ua) ? 'chrome'
              : /Safari\//.test(ua) ? 'safari' : 'other'
  const inApp = INAPP.find(([re]) => re.test(ua))?.[1] ?? null
  const safariMajor = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  return { os, browser, inApp, safariMajor, standalone }
}

/** 설치 안내 종류. 설치 안내 페이지의 탭과 같아요. */
export type GuideId = 'ios-safari' | 'ios-chrome' | 'android' | 'samsung' | 'pc-chrome' | 'pc-edge' | 'mac-safari'

export const GUIDE_LABELS: Record<GuideId, string> = { 'ios-safari': '아이폰 Safari', 'ios-chrome': '아이폰 크롬', android: '갤럭시·안드로이드 크롬', samsung: '갤럭시 삼성 인터넷', 'pc-chrome': 'PC·맥 크롬', 'pc-edge': 'PC 엣지', 'mac-safari': '맥 Safari' }

export function defaultGuide(p: Platform): GuideId {
  if (p.os === 'ios' || p.os === 'ipados') return p.browser === 'chrome' ? 'ios-chrome' : 'ios-safari'
  if (p.os === 'android') return p.browser === 'samsung' ? 'samsung' : 'android'
  if (p.os === 'mac' && p.browser === 'safari') return 'mac-safari'
  if (p.browser === 'edge') return 'pc-edge'
  return 'pc-chrome'
}

// 카카오톡 등 앱 안 브라우저에서 바깥 브라우저로 여는 주소. 열 방법이 없으면 null.
export function externalOpenUrl(p: Platform, url = window.location.href): string | null {
  if (p.inApp === 'kakao') return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
  if (p.os === 'android') {
    // intent 주소는 # 뒤를 쓸 수 없어서 화면 주소(#/...)는 빼고 사이트 첫 화면으로 열어요.
    const u = new URL(url)
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;end`
  }
  return null
}

// 카카오톡 등 앱 안 브라우저로 열렸으면 바로 바깥 브라우저(Safari, 크롬)로 넘겨요.
// 넘어가지 못한 경우(아이폰의 다른 앱 등)를 위해 화면에는 안내 버튼이 남아 있어요. 한 번만 시도해요.
export function autoOpenExternal() {
  try {
    const p = detectPlatform()
    if (!p.inApp || sessionStorage.getItem('external-tried')) return
    const ext = externalOpenUrl(p)
    if (!ext) return
    sessionStorage.setItem('external-tried', '1')
    window.location.href = ext
  } catch { /* 감지에 실패하면 그대로 둬요 */ }
}

/* ---------- 안드로이드·PC 크롬의 설치 버튼 (beforeinstallprompt) ----------
   이 이벤트는 페이지를 연 직후 한 번만 오기 때문에 앱이 켜질 때부터 받아 두고, 어느 화면에서든 꺼내 써요. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let deferred: InstallEvent | null = null
let installed = false
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export function listenInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; emit() })
  window.addEventListener('appinstalled', () => { deferred = null; installed = true; emit() })
}

export function useInstallPrompt() {
  const canInstall = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => !!deferred)
  const justInstalled = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => installed)
  const install = async () => {
    if (!deferred) return false
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    deferred = null
    emit()
    return outcome === 'accepted'
  }
  return { canInstall, justInstalled, install }
}
