import { useEffect, useState } from 'react'
import { auth, signup } from '../lib/api'
import { useSession } from '../lib/session'
import { COHORTS, type ConsentChoice, type Degree } from '../lib/types'
import { NO_CONSENT, TERMS_VERSION, requiredOk } from '../lib/legal'
import { ConsentForm } from '../components/ConsentForm'
import { Button, Card, ErrorText, Field, Input, Segmented, Select, Textarea } from '../components/ui'

type Method = 'choose' | 'code' | 'invite' | 'manual'

function Steps({ step }: { step: number }) {
  return (
    <div>
      <div className="flex justify-end text-sm text-muted">{step} / 3 단계</div>
      <div className="grid grid-cols-3 gap-1.5 mt-1">
        {[1, 2, 3].map((i) => <span key={i} className={`h-1.5 rounded-full ${i <= step ? 'bg-clay' : 'bg-line'}`} />)}
      </div>
    </div>
  )
}

export function Onboarding() {
  const { member, refresh, session } = useSession()
  const [name, setName] = useState(member?.name ?? '')
  const [cohort, setCohort] = useState<number>(member?.cohort ?? 1)
  const [degree, setDegree] = useState<Degree>('master')
  const [consent, setConsent] = useState<ConsentChoice>(NO_CONSENT)
  const [method, setMethod] = useState<Method>('choose')
  const [masked, setMasked] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [note, setNote] = useState(member?.request_note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [info, setInfo] = useState<string | null>(null)

  const step1Done = member?.consent_version === TERMS_VERSION && !!member?.name && !!member?.cohort

  // 승인을 기다리는 동안 20초마다, 그리고 화면으로 돌아올 때 결과를 확인해요.
  const waiting = member?.status === 'pending' && !!member.request_note
  useEffect(() => {
    if (!waiting) return
    const look = () => {
      if (document.visibilityState !== 'visible') return
      signup.bootstrap().then((m) => { if (m.status !== 'pending') return refresh() }).catch(() => { /* 연결이 끊기면 다음 차례에 */ })
    }
    const timer = setInterval(look, 20_000)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [waiting, refresh])

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null); setInfo(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const shell = (step: number, body: React.ReactNode) => (
    <div className="min-h-dvh bg-cream flex justify-center p-6">
      <div className="w-full max-w-[440px] flex flex-col gap-5">
        <Steps step={step} />
        {body}
        <ErrorText error={error} />
        {info && <p className="text-sm text-forest bg-forest-soft rounded-[12px] px-3 py-2">{info}</p>}
        <div className="flex-1" />
        <div className="flex justify-between text-sm text-muted">
          <span>{session?.user.email}</span>
          <button className="cursor-pointer text-clay-dark" onClick={() => auth.signOut()}>로그아웃</button>
        </div>
      </div>
    </div>
  )

  if (!member) return shell(1, <ErrorText error="회원 정보를 불러오지 못했어요. 새로고침해 주세요." />)

  if (member.status === 'suspended' || member.status === 'withdrawn') {
    return shell(3, <Card tone="sand"><h1 className="font-display font-bold text-2xl m-0">이용이 정지된 계정이에요</h1><p className="mt-2 text-muted">관리자에게 문의해 주세요.</p></Card>)
  }

  if (!step1Done) {
    return shell(1, (
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await signup.consent(TERMS_VERSION, consent); await signup.submit(name, cohort, true, degree); await refresh() }) }}>
        <h1 className="m-0 font-display font-bold text-[28px] leading-snug">처음 오셨군요.<br />이름과 기수를 알려 주세요</h1>
        <Field label="이름 (명단에 올라간 이름)"><Input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
        <Field label="기수">
          <Select value={cohort} onChange={(e) => setCohort(Number(e.target.value))}>
            {COHORTS.map((c) => <option key={c} value={c}>{c}기</option>)}
          </Select>
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-ink-soft">과정</span>
          <Segmented label="과정" value={degree} onChange={setDegree} options={[{ value: 'master', label: '석사' }, { value: 'phd', label: '박사' }]} />
          <span className="text-[13px] text-muted">석사 뒤 박사를 하셨다면 박사 기수와 박사를 골라 주세요. 석사 기수는 운영진이 함께 이어 드려요.</span>
        </div>
        <ConsentForm value={consent} onChange={setConsent} />
        <Button size="lg" disabled={busy || !requiredOk(consent) || !name.trim()}>동의하고 다음</Button>
      </form>
    ))
  }

  if (member.request_note && member.status === 'pending' && method === 'choose') {
    return shell(3, (
      <>
        <h1 className="m-0 font-display font-bold text-[28px] leading-snug">관리자 확인을<br />기다리고 있어요</h1>
        <p className="text-[15px] text-muted leading-relaxed">{member.name}님({member.cohort}기)의 승인 요청이 접수됐어요. 승인되면 이 화면이 자동으로 바뀌어요. 그사이 초대 코드를 받았다면 바로 입력할 수 있어요.</p>
        <Card tone="sand"><p className="m-0 text-sm text-ink-soft">남긴 메모: {member.request_note}</p></Card>
        <Button variant="outline" onClick={() => setMethod('invite')}>초대 코드 입력</Button>
        <Button variant="ghost" onClick={() => run(refresh)}>승인됐는지 다시 확인</Button>
      </>
    ))
  }

  if (member.status === 'rejected' && method === 'choose') {
    return shell(3, (
      <>
        <h1 className="m-0 font-display font-bold text-[28px] leading-snug">가입이 승인되지 않았어요</h1>
        <p className="text-muted">동문이 맞다면 관리자에게 초대 코드를 요청해 주세요.</p>
        <Button variant="outline" onClick={() => setMethod('invite')}>초대 코드 입력</Button>
      </>
    ))
  }

  if (method === 'choose') {
    return shell(2, (
      <>
        <h1 className="m-0 font-display font-bold text-[28px] leading-snug">동문이 맞는지<br />확인할게요</h1>
        <p className="text-[15px] text-muted leading-relaxed">{member.name}님({member.cohort}기), 아래 방법 중 하나를 골라 주세요.</p>
        <Button size="lg" disabled={busy}
          onClick={() => run(async () => { setMasked(await signup.sendRosterCode(member.name, member.cohort!)); setMethod('code') })}>
          명단 이메일로 코드 받기
        </Button>
        <Card tone="sand">
          <div className="font-bold">이 이메일을 쓸 수 없나요?</div>
          <p className="mt-1.5 mb-3 text-sm text-ink-soft leading-relaxed">관리자에게 카카오톡으로 받은 1회용 초대 코드로도 확인할 수 있어요.</p>
          <Button variant="outline" onClick={() => setMethod('invite')}>초대 코드 입력</Button>
        </Card>
        <button className="text-sm text-clay-dark cursor-pointer" onClick={() => setMethod('manual')}>명단에 없어요. 관리자에게 승인 요청할게요</button>
      </>
    ))
  }

  if (method === 'code') {
    return shell(2, (
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          const ok = await signup.verifyRosterCode(code)
          if (!ok) throw new Error('코드가 맞지 않아요. 다시 확인해 주세요')
          await refresh()
        })
      }}>
        <h1 className="m-0 font-display font-bold text-[28px] leading-snug">인증 코드를<br />입력해 주세요</h1>
        <p className="text-[15px] text-muted">명단에 등록된 <b>{masked}</b>으로 6자리 코드를 보냈어요. 10분 동안 유효해요.</p>
        <Field label="인증 코드">
          <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-2xl tracking-[0.5em]" />
        </Field>
        <div className="flex justify-between text-sm">
          <button type="button" className="cursor-pointer text-muted" onClick={() => setMethod('choose')}>← 다른 방법</button>
          <button type="button" className="cursor-pointer text-clay-dark" disabled={busy}
            onClick={() => run(async () => { setMasked(await signup.sendRosterCode(member.name, member.cohort!)); setInfo('코드를 다시 보냈어요') })}>코드 다시 받기</button>
        </div>
        <p className="text-xs text-muted text-center">연락처는 기본 비공개예요. 가입 뒤 프로필에서 공개 범위를 고를 수 있어요.</p>
        <Button size="lg" disabled={busy || code.length !== 6}>확인하고 계속하기</Button>
      </form>
    ))
  }

  if (method === 'invite') {
    return shell(2, (
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          const ok = await signup.redeemInvite(code)
          if (!ok) throw new Error('사용할 수 없는 코드예요. 이미 썼거나 7일이 지났을 수 있어요')
          await refresh()
        })
      }}>
        <h1 className="m-0 font-display font-bold text-[28px] leading-snug">초대 코드를<br />입력해 주세요</h1>
        <p className="text-[15px] text-muted">관리자에게 받은 8자리 코드예요. 예: ABCD-2345</p>
        <Field label="초대 코드">
          <Input required value={code} autoCapitalize="characters" maxLength={9}
            onChange={(e) => setCode(e.target.value.toUpperCase())} className="text-center text-2xl tracking-[0.2em]" />
        </Field>
        <button type="button" className="text-sm cursor-pointer text-muted text-left" onClick={() => { setMethod('choose'); setCode('') }}>← 다른 방법</button>
        <Button size="lg" disabled={busy || code.replace('-', '').length < 8}>확인하고 계속하기</Button>
      </form>
    ))
  }

  return shell(2, (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await signup.requestManual(note); await refresh(); setMethod('choose') }) }}>
      <h1 className="m-0 font-display font-bold text-[28px] leading-snug">관리자에게<br />승인을 요청할게요</h1>
      <p className="text-[15px] text-muted">관리자가 동문인지 확인할 수 있도록 짧게 적어 주세요.</p>
      <Field label="메모" hint="예: 3기 김OO입니다. 졸업 후 이메일이 바뀌었어요.">
        <Textarea required value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button type="button" className="text-sm cursor-pointer text-muted text-left" onClick={() => setMethod('choose')}>← 다른 방법</button>
      <Button size="lg" disabled={busy || !note.trim()}>승인 요청 보내기</Button>
    </form>
  ))
}
