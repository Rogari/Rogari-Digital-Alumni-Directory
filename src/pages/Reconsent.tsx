import { useState } from 'react'
import { auth, signup, storage } from '../lib/api'
import { useSession } from '../lib/session'
import { NO_CONSENT, TERMS_VERSION, requiredOk } from '../lib/legal'
import type { ConsentChoice, Member } from '../lib/types'
import { ConsentForm } from '../components/ConsentForm'
import { Button, ErrorText } from '../components/ui'

const hasOptional = (m: Member) =>
  !!(m.phone || m.company || m.title || m.bio || m.photo_path || m.fields?.length || m.links?.length)

/** 이미 승인된 회원에게 새 약관·처리방침 동의를 받습니다. */
export function Reconsent({ member }: { member: Member }) {
  const { refresh } = useSession()
  const [c, setC] = useState<ConsentChoice>(NO_CONSENT)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const first = !member.consent_version

  async function submit() {
    setBusy(true); setError(null)
    try {
      await signup.consent(TERMS_VERSION, c)
      if (!c.optional && member.photo_path) await storage.removeMine(member.id, ['profiles']).catch(() => {})
      await refresh()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-dvh bg-cream flex justify-center p-6">
      <div className="w-full max-w-[480px] flex flex-col gap-5">
        <h1 className="m-0 font-display font-extrabold text-[28px] leading-snug">
          {first ? <>이용약관과 개인정보<br />처리방침을 확인해 주세요</> : <>약관과 처리방침이<br />바뀌었어요</>}
        </h1>
        <p className="m-0 text-[15px] text-muted leading-relaxed">
          {member.name}님, 개인정보 보호법에 맞게 필수 동의와 선택 동의를 나눠서 다시 받고 있어요. 한 번만 확인하면 바로 이용할 수 있어요.
        </p>
        <ConsentForm value={c} onChange={setC} hasOptionalData={hasOptional(member)} />
        <ErrorText error={error} />
        <Button size="lg" variant="dark" disabled={busy || !requiredOk(c)} onClick={submit}>동의하고 계속하기</Button>
        <p className="m-0 text-sm text-muted">필수 항목에 동의하지 않으려면 로그아웃하거나, 동의한 뒤 내 프로필에서 탈퇴할 수 있어요.</p>
        <button className="self-start text-sm text-clay-dark cursor-pointer" onClick={() => auth.signOut()}>로그아웃</button>
      </div>
    </div>
  )
}
