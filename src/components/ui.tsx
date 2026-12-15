import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { storage } from '../lib/api'
import { initials } from '../lib/format'

type Variant = 'primary' | 'dark' | 'outline' | 'ghost' | 'forest' | 'danger' | 'light'
const variants: Record<Variant, string> = {
  primary: 'bg-clay text-white hover:bg-clay-dark',
  dark: 'bg-night text-white hover:bg-black',
  outline: 'border border-line-strong text-ink bg-transparent hover:bg-sand',
  ghost: 'text-ink-soft hover:bg-sand',
  forest: 'bg-night text-white hover:bg-black',
  danger: 'border border-red-300 text-red-700 hover:bg-red-50',
  light: 'bg-coral-ink text-white font-bold hover:bg-black',
}

export function Button({ variant = 'primary', size = 'md', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'sm' ? 'h-9 px-3.5 text-sm' : size === 'lg' ? 'h-14 px-6 text-[17px]' : 'h-11 px-5 text-[15px]'
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-[14px] font-sans font-bold transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${sz} ${variants[variant]} ${className}`}
    />
  )
}

export function Card({ children, className = '', tone = 'paper' }: { children: ReactNode; className?: string; tone?: 'paper' | 'sand' | 'forest' }) {
  const t = tone === 'sand' ? 'bg-sand' : tone === 'forest' ? 'bg-coral text-coral-ink' : 'bg-paper'
  return <div className={`rounded-[24px] p-5 md:p-6 ${t} ${className}`}>{children}</div>
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-ink-soft">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  )
}

const inputCls = 'w-full rounded-[14px] border border-line-strong bg-paper px-4 py-3 text-[15px] outline-none focus:border-clay'

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${inputCls} ${p.className ?? ''}`} />
}
export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={`${inputCls} min-h-28 ${p.className ?? ''}`} />
}
export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${inputCls} ${p.className ?? ''}`} />
}

export function Chip({ active, children, onClick, className = '' }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string }) {
  const cls = `inline-flex items-center h-9 px-3.5 rounded-full text-sm transition ${active ? 'bg-clay text-white font-bold' : 'bg-paper text-ink-soft hover:bg-clay-soft'} ${className}`
  return onClick
    ? <button type="button" onClick={onClick} className={`${cls} cursor-pointer`} aria-pressed={active}>{children}</button>
    : <span className={cls}>{children}</span>
}

export function Tag({ children, tone = 'sand' }: { children: ReactNode; tone?: 'sand' | 'clay' | 'forest' }) {
  const t = tone === 'clay' ? 'bg-[#FFD2C4] text-coral-ink' : tone === 'forest' ? 'bg-mint text-[#14532F]' : 'bg-clay-soft text-ink-soft'
  return <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold ${t}`}>{children}</span>
}

const bgs = ['#FFC9A8', '#C9C1FF', '#A9E5C4', '#FFE08A', '#F9B9CF', '#AFD3FF']
function bgFor(name: string) {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return bgs[h % bgs.length]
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
      <span aria-hidden="true" className="rounded-full flex items-center justify-center font-bold text-ink shrink-0"
        style={{ width: size, height: size, background: bgFor(name), fontSize: Math.round(size * 0.36) }}>
        {initials(name)}
      </span>
    )
}

export function PageTitle({ children, sub, action }: { children: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="m-0 font-display font-extrabold text-[26px] md:text-[30px] leading-tight">{children}</h1>
        {sub && <p className="mt-1.5 text-[15px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-[24px] border border-dashed border-line-strong p-8 text-center text-muted">{children}</div>
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  const msg = error instanceof Error ? error.message : String(error)
  return <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2">{msg}</p>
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
        className="bg-paper w-full md:max-w-lg rounded-t-[28px] md:rounded-[28px] p-6 max-h-[90vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="m-0 font-display font-extrabold text-xl">{title}</h2>
          <button onClick={onClose} aria-label="닫기" className="w-11 h-11 rounded-full hover:bg-sand cursor-pointer text-xl">×</button>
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
