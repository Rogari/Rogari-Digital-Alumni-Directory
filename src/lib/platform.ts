// 지금 보고 있는 기기와 브라우저를 알아내 설치 안내를 맞춰 보여 줘요.
export type InApp = 'kakao' | 'naver' | 'instagram' | 'facebook' | 'line' | 'band' | 'other'
export type Platform = {
  os: 'ios' | 'ipados' | 'android' | 'mac' | 'other'
  browser: 'safari' | 'chrome' | 'samsung' | 'edge' | 'firefox' | 'other'
  inApp: InApp | null
  safariMajor: number // iOS·맥 사파리 버전 (모르면 0)
  standalone: boolean
}

const INAPP: [RegExp, InApp][] = [
  [/KAKAOTALK/i, 'kakao'],
  [/NAVER\(inapp|NAVER\/|whale.*inapp/i, 'naver'],
  [/Instagram/i, 'instagram'],
  [/FBAN|FBAV|FB_IAB/i, 'facebook'],
  [/\bLine\//i, 'line'],
  [/BAND\//i, 'band'],
  [/DaumApps|everytimeApp|; wv\)/i, 'other'],
]

export function detectPlatform(ua = navigator.userAgent, nav: Navigator = navigator): Platform {
  const touchMac = /Macintosh/.test(ua) && nav.maxTouchPoints > 1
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
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (nav as Navigator & { standalone?: boolean }).standalone === true
  return { os, browser, inApp, safariMajor, standalone }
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
// 넘어가지 못한 경우(아이폰의 다른 앱 등)를 위해 화면에는 따로 안내 버튼이 남아 있어요. 한 번만 시도해요.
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

// 어떤 설치 안내를 보여 줄지. null 이면 안내하지 않아요(이미 앱으로 열었거나 설치할 방법이 없는 브라우저).
export type GuideKind = 'prompt' | 'inapp' | 'ios-safari' | 'ios-chrome' | 'ios-other' | 'android-manual' | 'mac-safari'

export function guideKind(p: Platform, hasPrompt: boolean): GuideKind | null {
  if (p.standalone) return null
  if (p.inApp) return 'inapp'
  if (hasPrompt) return 'prompt'
  if (p.os === 'ios' || p.os === 'ipados') return p.browser === 'chrome' ? 'ios-chrome' : p.browser === 'safari' ? 'ios-safari' : 'ios-other'
  if (p.os === 'android') return 'android-manual'
  if (p.os === 'mac' && p.browser === 'safari' && p.safariMajor >= 17) return 'mac-safari'
  return null
}
