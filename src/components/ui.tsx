import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { IconX } from '@tabler/icons-react'
import { storage } from '../lib/api'
import { initials } from '../lib/format'

type Variant = 'primary' | 'dark' | 'outline' | 'ghost' | 'forest' | 'danger' | 'light'
// DESIGN.md 4절. 강조는 행동 파랑(clay) 하나예요. forest·light는 예전 이름이라 남겨 두고 파랑·남색으로 그려요.
const variants: Record<Variant, string> = {
  primary: 'bg-clay text-on-clay hover:bg-clay-dark',
  dark: 'bg-night text-white hover:bg-night-soft',
  outline: 'border border-line-strong text-ink bg-paper hover:bg-sand',
  ghost: 'text-ink-soft hover:bg-sand',
  forest: 'bg-clay text-on-clay hover:bg-clay-dark',
  danger: 'border border-red-300 text-red-700 bg-paper hover:bg-red-50',
  light: 'bg-paper text-ink hover:bg-sand',
}

export function Button({ variant = 'primary', size = 'md', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'sm' ? 'h-11 px-3.5 text-sm' : size === 'lg' ? 'h-14 px-6 text-[17px]' : 'h-11 px-5 text-[15px]'
  // 비활성 버튼도 글씨 명암비 4.5:1을 지켜요 (흐리게 하지 않고 회색 면으로).
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-[12px] font-sans font-bold transition cursor-pointer disabled:cursor-not-allowed disabled:bg-sand disabled:text-muted disabled:border-transparent ${sz} ${variants[variant]} ${className}`}
    />
  )
}

/** Card: 테두리 없이 바탕색 차이로 묶어요. night는 남색 카드(다가오는 모임, 내 명함). forest는 예전 이름이에요. */
export function Card({ children, className = '', tone = 'paper' }: { children: ReactNode; className?: string; tone?: 'paper' | 'sand' | 'night' | 'forest' }) {
  const t = tone === 'sand' ? 'bg-sand' : tone === 'night' || tone === 'forest' ? 'bg-night text-white' : 'bg-paper'
  return <div className={`rounded-[16px] p-5 md:p-6 ${t} ${className}`}>{children}</div>
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-ink-soft">{label}</span>
      {children}
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
    </label>
  )
}

const inputCls = 'w-full rounded-[12px] border border-line-strong bg-paper px-4 py-3 text-[15px] outline-none focus:border-clay'

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${inputCls} ${p.className ?? ''}`} />
}
export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={`${inputCls} min-h-28 ${p.className ?? ''}`} />
}
export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${inputCls} ${p.className ?? ''}`} />
}

/** Chip (filter): 높이 44, 둥근 알약. 누를 수 있으면 테두리로 버튼처럼 보이게 해요. 선택하면 clay-soft 바탕 + clay 테두리. */
export function Chip({ active, children, onClick, className = '' }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string }) {
  const cls = `inline-flex items-center h-11 px-4 rounded-full border text-sm transition ${active ? 'bg-clay-soft border-clay text-clay-dark font-bold' : `bg-cream text-ink-soft ${onClick ? 'border-line-strong hover:bg-sand' : 'border-transparent'}`} ${className}`
  return onClick
    ? <button type="button" onClick={onClick} className={`${cls} cursor-pointer`} aria-pressed={active}>{children}</button>
    : <span className={cls}>{children}</span>
}

/** Badge: 모서리 6, 13px. 기본은 중립. clay는 검색어와 맞은 분야, coral은 공지·경조사, forest는 완료 상태만. */
export function Tag({ children, tone = 'sand' }: { children: ReactNode; tone?: 'sand' | 'clay' | 'coral' | 'forest' }) {
  const t = tone === 'clay' ? 'bg-clay-soft text-clay-dark' : tone === 'coral' ? 'bg-peach text-coral-ink' : tone === 'forest' ? 'bg-forest-soft text-forest' : 'bg-sand text-ink'
  return <span className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[13px] font-bold whitespace-nowrap ${t}`}>{children}</span>
}

/** Segmented control: 명함/목록 보기, 로그인 방법 같은 둘·셋 중 하나 고르기. */
export function Segmented<T extends string>({ value, options, onChange, label, className = '' }:
  { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex p-1 gap-1 bg-segment rounded-[12px] ${className}`}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`flex-1 h-11 px-4 rounded-[10px] text-[15px] cursor-pointer whitespace-nowrap ${value === o.value ? 'bg-paper text-ink font-bold' : 'text-ink-soft hover:text-ink'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Switch: 44×26. 켜짐 clay, 꺼짐 switch-off. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative shrink-0 w-11 h-[26px] rounded-full transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${checked ? 'bg-clay' : 'bg-switch-off'}`}>
      <span aria-hidden="true" className={`absolute top-[3px] w-5 h-5 rounded-full bg-paper transition-all ${checked ? 'left-[21px]' : 'left-[3px]'}`} />
    </button>
  )
}

export function Avatar({ name, path, size = 48 }: { name: string; path?: string | null; size?: number }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    if (path) storage.urls([path]).then((m) => alive && setSrc(m[path] ?? null)).catch(() => {})
    else setSrc(null)
    return () => { alive = false }
  }, [path])
  return src
    ? <img src={src} alt="" width={size} height={size} className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />
    : (
      <span aria-hidden="true" className="rounded-full flex items-center justify-center font-bold text-clay-dark bg-avatar shrink-0"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
        {initials(name)}
      </span>
    )
}

export function PageTitle({ children, sub, action }: { children: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="m-0 font-display font-bold text-[23px] md:text-[30px] leading-tight">{children}</h1>
        {sub && <p className="m-0 mt-1.5 text-[15px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-[16px] border border-dashed border-line-strong p-8 text-center text-muted">{children}</div>
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  const msg = error instanceof Error ? error.message : String(error)
  return <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-[12px] px-3 py-2">{msg}</p>
}

export function Spinner() {
  return <div className="py-16 text-center text-muted" role="status">불러오는 중…</div>
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end md:items-center justify-center p-0 md:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className="bg-paper w-full md:max-w-lg rounded-t-[16px] md:rounded-[16px] p-6 max-h-[90vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="m-0 font-display font-bold text-xl">{title}</h2>
          <button onClick={onClose} aria-label="닫기" className="w-11 h-11 rounded-[12px] hover:bg-sand cursor-pointer inline-flex items-center justify-center"><IconX size={22} stroke={2} aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** 비동기 작업 상태를 다루는 작은 도우미 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    setLoading(true)
    fn().then((d) => { if (alive) { setData(d); setError(null) } })
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  return { data, error, loading, reload: () => setTick((t) => t + 1), setData }
}
