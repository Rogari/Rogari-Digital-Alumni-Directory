// 알림 종류와 이 기기의 푸시 구독. 종류 목록은 supabase 의 notify_types() 와 같아야 해요.
import { notify } from './api'

export const NOTIFY_TYPES: { t: string; label: string; admin?: boolean }[] = [
  { t: 'notice', label: '새 공지' },
  { t: 'event', label: '새 일정 (전체, 내 기수, 내 소모임)' },
  { t: 'group', label: '기수 방·소모임 소식 (내 방 새 글, 새 소모임)' },
  { t: 'comment', label: '내 글에 달린 댓글' },
  { t: 'account', label: '내 계정 (가입 승인 결과)' },
  { t: 'admin_signup', label: '새 가입 신청', admin: true },
  { t: 'admin_report', label: '신고, 정보 삭제 요청', admin: true },
  { t: 'admin_faculty', label: '교수님 동의 결과', admin: true },
]
export const DEFAULT_PUSH = NOTIFY_TYPES.map((x) => x.t)
export const DEFAULT_EMAIL = ['account', 'admin_signup', 'admin_report', 'admin_faculty']

export type PushState = 'unsupported' | 'install-first' | 'not-ready' | 'blocked' | 'off' | 'on'

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

async function registration() {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)) ?? null
}

/** 이 기기에서 알림을 받을 수 있는지, 켜져 있는지 */
export async function pushState(): Promise<PushState> {
  // 아이폰·아이패드는 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요(iOS 16.4 이상).
  if (isIos() && !isStandalone()) return 'install-first'
  if (!('PushManager' in window) || !('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const reg = await registration()
  if (!reg) return 'not-ready'
  const sub = await reg.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

function deviceName() {
  const ua = navigator.userAgent
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || isIos() ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : '기기'
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : ''
  return `${os}${br ? ` · ${br}` : ''}${isStandalone() ? ' (앱)' : ''}`
}

function keyBytes(b64: string) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON()
  await notify.saveSubscription({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? '', auth: j.keys?.auth ?? '', device: deviceName() })
}

/** 알림 허용을 묻고, 이 기기를 구독해 서버에 저장해요. 버튼을 누른 직후에 불러야 해요(아이폰 규칙). */
export async function enablePush() {
  const reg = await registration()
  if (!reg) throw new Error('배포된 사이트(또는 홈 화면 앱)에서만 알림을 켤 수 있어요')
  const key = await notify.vapidKey()
  if (!key) throw new Error('운영진이 알림 설정을 아직 마치지 않았어요. 조금 뒤에 다시 시도해 주세요')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('알림이 허용되지 않았어요. 브라우저나 휴대폰 설정에서 이 사이트의 알림을 허용해 주세요')
  let sub = await reg.pushManager.getSubscription()
  if (sub && sub.options.applicationServerKey) {
    const cur = new Uint8Array(sub.options.applicationServerKey)
    const want = keyBytes(key)
    if (cur.length !== want.length || cur.some((b, i) => b !== want[i])) { await sub.unsubscribe(); sub = null }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) })
  await save(sub)
}

export async function disablePush() {
  const sub = await (await registration())?.pushManager.getSubscription()
  if (!sub) return
  await notify.removeSubscription(sub.endpoint).catch(() => {})
  await sub.unsubscribe()
}

/** 앱을 열 때 이 기기의 구독을 서버와 맞춰요(브라우저가 구독을 새로 바꾼 경우 대비). */
export async function syncPush() {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    const sub = await (await registration())?.pushManager.getSubscription()
    if (sub) await save(sub)
  } catch { /* 다음에 다시 */ }
}
