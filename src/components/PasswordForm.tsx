import { useState } from 'react'
import { auth } from '../lib/api'
import { useSession } from '../lib/session'
import { Button, ErrorText, Field, Input } from './ui'

const MIN_PASSWORD = 8

export function PasswordForm({ onDone, submitLabel }: { onDone?: () => void; submitLabel?: string }) {
  const { refresh } = useSession()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [done, setDone] = useState(false)

  const tooShort = pw.length > 0 && pw.length < MIN_PASSWORD
  const mismatch = pw2.length > 0 && pw !== pw2

  async function submit() {
    setBusy(true); setError(null); setDone(false)
    try {
      await auth.setPassword(pw)
      setPw(''); setPw2(''); setDone(true)
      await refresh()
      onDone?.()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <Field label="새 비밀번호" hint={tooShort ? `${MIN_PASSWORD}자 이상으로 정해 주세요` : `${MIN_PASSWORD}자 이상`}>
        <Input type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required value={pw} onChange={(e) => setPw(e.target.value)} />
      </Field>
      <Field label="한 번 더" hint={mismatch ? '두 비밀번호가 달라요' : undefined}>
        <Input type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </Field>
      <ErrorText error={error} />
      <div className="flex items-center gap-3">
        <Button variant="dark" disabled={busy || pw.length < MIN_PASSWORD || pw !== pw2}>{submitLabel ?? '비밀번호 저장'}</Button>
        {done && <span className="text-forest text-sm" role="status">저장했어요. 다음부터 비밀번호로 로그인할 수 있어요</span>}
      </div>
    </form>
  )
}
