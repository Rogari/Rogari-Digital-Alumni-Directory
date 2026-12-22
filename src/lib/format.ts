import { DEGREE_LABEL, type Degree, type Program } from './types'

const tz = 'Asia/Seoul'

export function fmtDate(iso: string) {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: tz, month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(iso))
}
export function fmtDateTime(iso: string) {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: tz, month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}
export function fmtTime(iso: string) {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}
export function fmtAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return '방금'
  if (s < 3600) return `${Math.floor(s / 60)}분 전`
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}일 전`
  return new Intl.DateTimeFormat('ko-KR', { timeZone: tz, year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(iso))
}
export function fmtBytes(n: number) {
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)}MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)}GB`
}
/** datetime-local 입력값(한국 시간) <-> ISO */
export function toLocalInput(iso: string | null) {
  if (!iso) return ''
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000)
  return d.toISOString().slice(0, 16)
}
export function fromLocalInput(v: string) {
  return v ? new Date(v + ':00+09:00').toISOString() : null
}
export function initials(name: string) {
  const n = name.trim()
  if (!n) return '?'
  return /[가-힣]/.test(n) ? n.slice(-2) : n.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()
}
export function maskEmail(e: string) {
  const [u, d] = e.split('@')
  return `${u.slice(0, 1)}***@${d}`
}

/** 사람이 적은 링크를 열 수 있는 주소로. https:// 가 없으면 붙이고, 웹 주소가 아니면 null. */
export function webUrl(raw: string): string | null {
  const s = raw.trim()
  if (!s || /\s/.test(s)) return null
  const full = /^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/\//, '')}`
  try {
    const u = new URL(full)
    // javascript:, mailto: 같은 주소나 점이 없는 낱말은 링크로 보지 않아요.
    return u.hostname.includes('.') && !u.username ? full : null
  } catch { return null }
}

/** "석사 2기 · 박사 4기". 과정 정보가 없으면 "2기". */
export function fmtPrograms(programs: Program[] | null | undefined, cohort: number | null) {
  if (!programs?.length) return cohort ? `${cohort}기` : ''
  return programs.map((p) => `${DEGREE_LABEL[p.degree]} ${p.cohort}기`).join(' · ')
}
/** 기수·학위 거르기. 기수와 학위를 같이 고르면 그 기수의 그 학위만 (예: 4기 박사). */
export function matchProgram(programs: Program[] | null | undefined, cohort: number | null, f: { cohort?: number; degree?: Degree }) {
  const list = programs?.length ? programs : cohort ? [{ cohort, degree: 'master' as Degree }] : []
  return list.some((p) => (!f.cohort || p.cohort === f.cohort) && (!f.degree || p.degree === f.degree))
}
