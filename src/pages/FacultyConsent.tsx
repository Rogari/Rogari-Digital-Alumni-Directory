import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { faculty } from '../lib/api'
import { fmtDate } from '../lib/format'
import { OPERATOR, SITE_NAME } from '../lib/legal'
import type { FacultyConsentStatus } from '../lib/types'
import { Button, Card, ErrorText, Spinner, useAsync } from '../components/ui'
import { Contact } from '../components/LegalPage'

const DONE: Record<FacultyConsentStatus, string> = {
  agreed: '동의해 주셔서 감사합니다. 승인된 동문에게 프로필이 보입니다. 이 링크에서 언제든 철회하실 수 있어요.',
  declined: '거절하셨습니다. 프로필은 게시되지 않고, 운영진이 등록된 정보를 지웁니다.',
  withdrawn: '동의를 철회하셨습니다. 프로필이 바로 내려갔고, 운영진이 등록된 정보를 지웁니다.',
  requested: '', pending: '',
}

/** 교수님이 메일 링크로 여는 동의 화면. 로그인하지 않아요. */
export function FacultyConsent() {
  const token = useParams().token ?? ''
  const view = useAsync(() => faculty.consentView(token), [token])
  const [status, setStatus] = useState<FacultyConsentStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function answer(agree: boolean) {
    setBusy(true); setError(null)
    try { setStatus(await faculty.consentRespond(token, agree)) } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const v = view.data
  const st = status ?? v?.status
  const expired = !!v?.expires_at && new Date(v.expires_at) < new Date() && st !== 'agreed'

  return (
    <div className="min-h-dvh bg-cream flex justify-center p-6">
      <div className="w-full max-w-[560px] flex flex-col gap-4">
        <p className="m-0 text-sm font-bold text-clay-dark">{SITE_NAME} · 교수진 프로필 게시 동의</p>
        {view.loading ? <Spinner /> : !v ? (
          <Card><p className="m-0">링크가 맞지 않거나, 내용이 바뀌어 새 링크가 보내졌을 수 있어요. 운영진(<Contact />)에게 문의해 주세요.</p></Card>
        ) : (
          <>
            <h1 className="m-0 font-display font-extrabold text-[26px] leading-snug">{v.name} 교수님,<br />아래 내용을 게시해도 될까요?</h1>
            <Card className="flex flex-col gap-1.5 text-[15px]">
              {([['직위', v.position], ['연구실', v.lab], ['연구 분야', v.fields?.join(', ')], ['소개', v.bio], ['이메일', v.email], ['홈페이지', v.homepage], ['사진', v.has_photo ? '프로필 사진 1장' : null]] as const)
                .filter(([, x]) => x).map(([k, x]) => (
                  <div key={k} className="flex gap-3"><b className="w-20 shrink-0">{k}</b><span className="whitespace-pre-wrap break-all text-ink-soft">{x}</span></div>
                ))}
            </Card>
            <Card tone="sand" className="text-sm leading-relaxed">
              <ul className="m-0 pl-5 list-disc">
                <li>보는 사람: 본인 확인을 마친 동문 회원만. 로그인하지 않은 사람과 검색엔진에는 보이지 않아요.</li>
                <li>목적: 동문과 교수님 사이의 연락과 교류</li>
                <li>보유 기간: 동의를 철회하실 때까지. 철회하시면 바로 내려가요.</li>
                <li>동의하지 않으셔도 아무 불이익이 없고, 동의 전에는 게시되지 않아요.</li>
                <li>내용을 고치고 싶으시면 운영진(<Contact />)에게 알려 주세요. 고친 뒤 다시 확인을 여쭤요.</li>
              </ul>
              <p className="m-0 mt-2 text-muted">운영: {OPERATOR} · <a href="#/privacy" target="_blank" rel="noopener">개인정보 처리방침</a></p>
            </Card>
            <ErrorText error={error} />
            {st && DONE[st] && <p className="m-0 text-forest bg-forest-soft rounded-xl px-3 py-2">{DONE[st]}</p>}
            {st === 'agreed' ? (
              <Button variant="outline" disabled={busy} onClick={() => answer(false)}>동의 철회하기</Button>
            ) : expired ? (
              <p className="m-0 text-sm text-muted">링크 기한({v.expires_at && fmtDate(v.expires_at)})이 지났어요. 운영진에게 새 링크를 요청해 주세요.</p>
            ) : (
              <div className="flex gap-2">
                <Button size="lg" variant="dark" className="flex-1" disabled={busy} onClick={() => answer(true)}>동의해요</Button>
                {st !== 'declined' && st !== 'withdrawn' && <Button size="lg" variant="outline" disabled={busy} onClick={() => answer(false)}>원하지 않아요</Button>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
