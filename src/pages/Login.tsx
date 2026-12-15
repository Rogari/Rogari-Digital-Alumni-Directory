import { useState } from 'react'
import { Link } from 'react-router-dom'
import { auth } from '../lib/api'
import { Button, ErrorText, Field, Input } from '../components/ui'
import { LegalFooter } from '../components/LegalPage'
import { InAppNotice } from '../components/InstallCard'

// 구글 로그인은 Supabase에 Google 공급자를 켠 뒤 VITE_GOOGLE_LOGIN=true 로 보이게 합니다.
const GOOGLE = import.meta.env.VITE_GOOGLE_LOGIN === 'true'

export function Login() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-dvh bg-cream flex flex-col md:flex-row">
      <div className="bg-night text-white m-3 md:m-4 rounded-[28px] md:flex-[1_1_45%] px-6 py-9 md:p-14 flex flex-col justify-end">
        <div className="max-w-[460px]">
          <div className="inline-flex bg-white rounded-[18px] px-4 py-3 mb-6"><img src={`${import.meta.env.BASE_URL}deu-logo.png`} alt="동의대학교 DONG-EUI UNIVERSITY" width={200} height={64} className="h-12 md:h-14 w-auto" /></div>
          <div aria-hidden="true" className="flex gap-2"><span className="w-12 h-12 rounded-[14px] bg-clay flex items-center justify-center font-extrabold">AI</span><span className="w-12 h-12 rounded-full bg-coral" /><span className="w-12 h-12 rounded-[14px] bg-mint" /><span className="w-12 h-12 rounded-full bg-butter" /></div>
          <p className="mt-5 text-sm text-[#B9B4FF] font-bold">인공지능학과 동문 커뮤니티</p>
          <h1 className="mt-2 font-extrabold text-[32px] md:text-[44px] leading-snug">다시 만나서<br />반가워요</h1>
          <p className="mt-3 text-[15px] text-[#C9C9D6] leading-relaxed">명단에 있는 동문만 들어올 수 있어요. 처음이면 로그인한 뒤 본인 확인을 한 번 거쳐요.</p>
        </div>
      </div>
      <div className="md:flex-[1_1_55%] flex items-center justify-center p-6 md:p-14">
      <div className="w-full max-w-[420px] flex flex-col gap-6">
        <InAppNotice />

        {GOOGLE && <>
        <Button size="lg" variant="outline" className="bg-paper" disabled={busy} onClick={() => run(auth.google)}>
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
          구글 계정으로 계속하기
        </Button>

        <div className="flex items-center gap-3 text-sm text-muted"><span className="flex-1 h-px bg-line" />또는 이메일로<span className="flex-1 h-px bg-line" /></div>
        </>}

        {!sent ? (
          <form className="flex flex-col gap-3" onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              if (password) await auth.signInWithPassword(email.trim(), password)
              else { await auth.sendEmailCode(email.trim()); setSent(true) }
            })
          }}>
            <Field label="이메일">
              <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            </Field>
            <Field label="비밀번호" hint="비밀번호를 정했다면 넣어 주세요. 비워 두면 이메일로 로그인 코드를 보내 드려요.">
              <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button size="lg" variant="dark" disabled={busy || !email}>{password ? '로그인' : '로그인 코드 받기'}</Button>
            {password && (
              <button type="button" className="text-sm text-clay cursor-pointer" disabled={busy || !email}
                onClick={() => run(async () => { setPassword(''); await auth.sendEmailCode(email.trim()); setSent(true) })}>
                비밀번호를 잊었어요. 코드로 로그인할게요
              </button>
            )}
          </form>
        ) : (
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); run(() => auth.verifyEmailCode(email.trim(), code.trim())) }}>
            <p className="text-[15px] text-ink-soft"><b>{email}</b>으로 보낸 6자리 코드를 입력해 주세요.</p>
            <Field label="로그인 코드">
              <Input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} required value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-2xl tracking-[0.4em]" />
            </Field>
            <Button size="lg" variant="dark" disabled={busy || code.length < 6}>로그인</Button>
            <button type="button" className="text-sm text-clay cursor-pointer" onClick={() => { setSent(false); setCode('') }}>이메일 다시 입력</button>
          </form>
        )}
        <ErrorText error={error} />
        <p className="text-xs text-muted text-center">처음 로그인하면 <Link to="/terms">이용약관</Link>과 <Link to="/privacy">개인정보 처리방침</Link>을 확인하고 동의하는 단계로 이어져요.</p>
        <LegalFooter className="justify-center" />
      </div>
      </div>
    </div>
  )
}
