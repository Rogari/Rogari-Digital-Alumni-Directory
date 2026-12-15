import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CONTACT_EMAIL } from '../lib/legal'

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="max-w-3xl mx-auto p-6 md:p-10 leading-relaxed text-[15px] text-ink-soft [&_h2]:font-display [&_h2]:text-lg [&_h2]:text-ink [&_h2]:mt-8 [&_h2]:mb-2 [&_li]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_td:first-child]:whitespace-nowrap [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm [&_th]:border [&_th]:border-line [&_th]:bg-sand [&_th]:p-2 [&_th]:text-left [&_td]:border [&_td]:border-line [&_td]:p-2 [&_td]:align-top">
      <Link to="/">← 돌아가기</Link>
      <h1 className="font-display text-2xl text-ink mt-4 mb-1">{title}</h1>
      <p className="text-sm text-muted m-0"><Link to="/terms">이용약관</Link> · <Link to="/privacy">개인정보 처리방침</Link></p>
      {children}
    </div>
  )
}

export function Contact() {
  return CONTACT_EMAIL ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : <b>(운영진 이메일 준비 중)</b>
}

/** 화면 아래에 붙는 법적 고지 링크 */
export function LegalFooter({ className = '' }: { className?: string }) {
  return (
    <footer className={`text-xs text-muted flex flex-wrap gap-x-3 gap-y-1 ${className}`}>
      <Link to="/terms" className="text-muted">이용약관</Link>
      <Link to="/privacy" className="text-muted font-bold">개인정보 처리방침</Link>
      {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`} className="text-muted">문의·권리침해 신고 {CONTACT_EMAIL}</a>}
    </footer>
  )
}
