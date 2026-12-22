import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { auth, members, signup, storage, type ProfilePatch } from '../lib/api'
import { TERMS_VERSION } from '../lib/legal'
import { resizeProfile, newFileName } from '../lib/image'
import { useSession, useMe } from '../lib/session'
import { fmtAgo, fmtDateTime, fmtPrograms, webUrl } from '../lib/format'
import { FIELD_OPTIONS, type Link as LinkT, type MemberHistory, type Privacy, type Visibility } from '../lib/types'
import { Avatar, Button, Card, Chip, ErrorText, Field, Input, Modal, PageTitle, Textarea, useAsync } from '../components/ui'
import { PasswordForm } from '../components/PasswordForm'
import { NotificationSettings } from '../components/NotificationSettings'
import { PrefillCard } from '../components/PrefillCard'
import { MyCard } from '../components/MyCard'
import { useHasPassword } from '../lib/session'

const VIS: { v: Visibility; label: string }[] = [
  { v: 'all', label: '전체 동문' }, { v: 'cohort', label: '같은 기수만' }, { v: 'private', label: '비공개' },
]

function VisSelect({ value, onChange, label }: { value: Visibility; onChange: (v: Visibility) => void; label: string }) {
  return (
    <select aria-label={`${label} 공개 범위`} value={value} onChange={(e) => onChange(e.target.value as Visibility)}
      className="h-11 rounded-[12px] border border-line-strong bg-paper px-3 text-sm text-ink">
      {VIS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
    </select>
  )
}

/** 고르는 즉시 '다른 기수 동문에게 보이는 것'을 한 줄로 (DESIGN.md 4.2) */
function othersSee(p: Privacy) {
  const items: [keyof Omit<Privacy, 'member_id'>, string][] = [['email', '이메일'], ['phone', '전화'], ['company', '직장'], ['title', '직함'], ['bio', '소개'], ['links', '링크']]
  return ['이름·기수', ...items.filter(([k]) => p[k] === 'all').map(([, l]) => l)].join(', ')
}

const LABELS: Record<string, string> = {
  name: '이름', cohort: '기수', email: '연락 이메일', phone: '전화', company: '직장', title: '직함', fields: '분야',
  bio: '소개', links: '링크', photo_path: '사진', mentor: '멘토 가능', status: '상태', role: '역할', last_confirmed_at: '최근 확인',
}

function diffKeys(h: MemberHistory) {
  return Object.keys(LABELS).filter((k) => JSON.stringify((h.old_data as Record<string, unknown>)[k]) !== JSON.stringify((h.new_data as Record<string, unknown>)[k]))
}

export function MyProfile() {
  const hasPassword = useHasPassword()
  const me = useMe()
  const { refresh, session } = useSession()
  const [form, setForm] = useState<ProfilePatch>({})
  const [privacy, setPrivacy] = useState<Privacy | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [removeRoster, setRemoveRoster] = useState(false)
  const [optOutOpen, setOptOutOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  const [cardOpen, setCardOpen] = useState(() => params.get('card') === '1')
  const opt = me.optional_consent
  const programs = useAsync(() => members.myPrograms(me.id), [me.id])
  const consents = useAsync(() => signup.consents(), [me.consent_version, me.optional_consent])
  const setOptional = (on: boolean) => run(async () => {
    await signup.consent(TERMS_VERSION, { terms: true, privacy: true, age14: true, optional: on })
    if (!on) await storage.removeMine(me.id, ['profiles']).catch(() => {})
    await refresh(); setOptOutOpen(false)
  })
  const history = useAsync(() => (historyOpen ? members.history(me.id) : Promise.resolve([])), [historyOpen])
  const [oldPhotos, setOldPhotos] = useState<Record<string, string>>({})

  useEffect(() => {
    setForm({ email: me.email, phone: me.phone, company: me.company, title: me.title, fields: me.fields, bio: me.bio, links: me.links, mentor: me.mentor })
    members.privacy(me.id).then(setPrivacy).catch(setError)
  }, [me])

  useEffect(() => {
    if (!history.data) return
    const paths = history.data.flatMap((h) => [h.old_data.photo_path, h.new_data.photo_path])
    storage.urls(paths).then(setOldPhotos).catch(() => {})
  }, [history.data])

  const set = <K extends keyof ProfilePatch>(k: K, v: ProfilePatch[K]) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }
  const links = (form.links ?? []) as LinkT[]

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return
    await run(async () => {
      const blob = await resizeProfile(file)
      const path = await storage.upload(`profiles/${me.id}/${newFileName()}`, blob)
      await members.update(me.id, { photo_path: path })   // 이전 사진은 지우지 않고 이력에 남깁니다
      await refresh()
    })
  }

  async function save() {
    await run(async () => {
      const cleanLinks = links.filter((l) => l.url.trim()).map((l) => {
        const url = webUrl(l.url)
        if (!url) throw new Error(`링크 주소를 다시 확인해 주세요: ${l.url.trim()}`)
        return { label: l.label.trim(), url }
      })
      await members.update(me.id, { ...form, links: cleanLinks, last_confirmed_at: new Date().toISOString() })
      if (privacy) {
        const { member_id: _m, ...p } = privacy
        void _m
        await members.setPrivacy(me.id, p)
      }
      await refresh()
      setSaved(true)
    })
  }

  const vis = (k: keyof Omit<Privacy, 'member_id'>, label: string) =>
    privacy && <VisSelect label={label} value={privacy[k]} onChange={(v) => setPrivacy({ ...privacy, [k]: v })} />

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-4">
      <PageTitle sub="항목 옆에서 누구에게 보일지 고를 수 있어요." action={<div className="flex gap-2"><Button size="sm" onClick={() => setCardOpen(true)}>내 명함</Button><Button variant="outline" size="sm" onClick={() => setHistoryOpen(true)}>변경 이력</Button></div>}>내 프로필</PageTitle>
      <MyCard me={me} programs={programs.data} privacy={privacy} open={cardOpen} onClose={() => { setCardOpen(false); if (params.has('card')) setParams({}, { replace: true }) }} />

      <Card className="flex items-center gap-5">
        <Avatar name={me.name} path={me.photo_path} size={96} />
        <div className="flex flex-col gap-2">
          <div className="font-display text-2xl">{me.name} <span className="text-base text-muted font-sans">{fmtPrograms(programs.data, me.cohort)}</span></div>
          {opt && <label className="inline-flex">
            <span className="sr-only">프로필 사진 올리기</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
            <span className="inline-flex items-center h-11 px-4 rounded-[12px] border border-line-strong cursor-pointer hover:bg-sand text-sm">{busy ? '처리 중…' : '사진 바꾸기'}</span>
          </label>}
          <span className="text-xs text-muted">올리면 자동으로 512px로 줄여요. 이름과 기수는 관리자에게 요청해 바꿔요.</span>
        </div>
      </Card>

      <PrefillCard />

      {!opt && (
        <Card tone="sand" className="flex flex-col gap-2">
          <div className="font-bold">사진, 전화, 직장 같은 선택 항목을 넣으려면 동의가 필요해요</div>
          <p className="m-0 text-sm text-ink-soft leading-relaxed">목적: 동문 간 연락과 교류, 멘토링. 항목: 프로필 사진, 전화번호, 직장, 직함, 연구·관심 분야, 소개, 외부 링크, 멘토 가능 여부. 보유: 동의를 거두거나 탈퇴할 때까지. 동의하지 않아도 이용에 불이익은 없어요.</p>
          <Button className="self-start" disabled={busy} onClick={() => setOptional(true)}>선택 항목 수집·이용에 동의하기</Button>
        </Card>
      )}

      <Card className="flex flex-col gap-4">
        <div className="flex items-end gap-2">
          <div className="flex-1"><Field label="연락 이메일"><Input type="email" value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Field></div>
          {vis('email', '이메일')}
        </div>
        <fieldset disabled={!opt} className="contents">
        <div className="flex items-end gap-2">
          <div className="flex-1"><Field label="직장"><Input value={form.company ?? ''} onChange={(e) => set('company', e.target.value)} /></Field></div>
          {vis('company', '직장')}
        </div>
        <div className="flex items-end gap-2">
          <div className="flex-1"><Field label="직함"><Input value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} /></Field></div>
          {vis('title', '직함')}
        </div>
        <div className="flex items-end gap-2">
          <div className="flex-1"><Field label="전화"><Input type="tel" value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} placeholder="010-0000-0000" /></Field></div>
          {vis('phone', '전화')}
        </div>
        <div>
          <span className="text-sm text-ink-soft">연구·관심 분야</span>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {FIELD_OPTIONS.map((f) => {
              const on = (form.fields ?? []).includes(f)
              return <Chip key={f} active={on} onClick={() => set('fields', on ? (form.fields ?? []).filter((x) => x !== f) : [...(form.fields ?? []), f])}>{f}</Chip>
            })}
          </div>
        </div>
        <label className="flex items-center gap-2.5 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-forest" checked={!!form.mentor} onChange={(e) => set('mentor', e.target.checked)} /> 후배 멘토링 가능해요</label>
        <div className="flex items-start gap-2">
          <div className="flex-1"><Field label="소개"><Textarea value={form.bio ?? ''} maxLength={1000} onChange={(e) => set('bio', e.target.value)} /></Field></div>
          <div className="pt-7">{vis('bio', '소개')}</div>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-soft">링크 (논문, GitHub, 블로그)</span>
            {vis('links', '링크')}
          </div>
          <div className="flex flex-col gap-2 mt-2">
            {links.map((l, i) => (
              <div key={i} className="flex gap-2">
                <Input aria-label="링크 이름" className="w-1/3" placeholder="GitHub" value={l.label} onChange={(e) => set('links', links.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
                <Input aria-label="링크 주소" type="url" placeholder="https://" value={l.url} onChange={(e) => set('links', links.map((x, j) => j === i ? { ...x, url: e.target.value } : x))} />
                <Button variant="ghost" aria-label="링크 삭제" onClick={() => set('links', links.filter((_, j) => j !== i))}>×</Button>
              </div>
            ))}
            {links.length < 6 && <Button variant="outline" size="sm" className="self-start" onClick={() => set('links', [...links, { label: '', url: '' }])}>링크 추가</Button>}
          </div>
        </div>
        </fieldset>
        {privacy && <p className="m-0 text-sm text-ink-soft bg-sand rounded-[12px] px-4 py-3" role="status">다른 기수 동문에게 보이는 것: {othersSee(privacy)}</p>}
        <ErrorText error={error} />
        <div className="flex items-center gap-3">
          <Button size="lg" disabled={busy} onClick={save} className="flex-1">저장하기</Button>
          {saved && <span className="text-forest text-sm" role="status">저장했어요</span>}
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <div className="font-bold">비밀번호</div>
        <p className="m-0 text-sm text-ink-soft">{hasPassword
          ? '비밀번호가 설정돼 있어요. 바꾸려면 새 비밀번호를 넣어 주세요.'
          : '비밀번호를 정하면 다음부터 로그인 코드 없이 이메일과 비밀번호로 들어올 수 있어요.'}</p>
        <PasswordForm submitLabel={hasPassword ? '비밀번호 바꾸기' : '비밀번호 정하기'} />
      </Card>

      <NotificationSettings />

      <Card tone="sand" className="flex flex-col gap-3">
        <div className="font-bold">계정</div>
        <div className="text-sm text-ink-soft">로그인 이메일 {session?.user.email ?? '-'} · 본인 확인 {me.verified_via === 'roster_email' ? '명단 이메일' : me.verified_via === 'email_code' ? '인증 코드' : me.verified_via === 'invite' ? '초대 코드' : '관리자 승인'}</div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => auth.signOut()}>로그아웃</Button>
          <Button variant="outline" size="sm" onClick={() => auth.signOut(true)}>모든 기기에서 로그아웃</Button>
        </div>
      </Card>

      <Card className="flex flex-col gap-2">
        <div className="font-bold">동의 기록</div>
        <p className="m-0 text-sm text-ink-soft">
          이용약관·개인정보 처리방침 {me.consent_version} 버전{me.consent_at ? `, ${fmtDateTime(me.consent_at)}에 동의` : ''} · 선택 항목 {opt ? '동의함' : '동의 안 함'}
        </p>
        {consents.data && consents.data.length > 1 && (
          <details className="text-xs text-muted">
            <summary className="cursor-pointer">이전 기록 {consents.data.length}건</summary>
            <ul className="m-0 mt-1 pl-4">
              {consents.data.map((c) => <li key={c.id}>{fmtDateTime(c.agreed_at)} · {c.version} · 선택 {c.optional_profile ? '동의' : '미동의'}</li>)}
            </ul>
          </details>
        )}
        <div className="flex flex-wrap gap-2 text-sm">
          <a href="#/terms" target="_blank" rel="noopener">이용약관</a>
          <a href="#/privacy" target="_blank" rel="noopener">개인정보 처리방침</a>
          {opt && <button className="cursor-pointer text-clay-dark ml-auto" onClick={() => setOptOutOpen(true)}>선택 항목 동의 거두기</button>}
        </div>
      </Card>

      {/* 로그아웃과 헷갈려 누르지 않도록 화면 맨 아래에 따로 둬요 */}
      <Card className="flex flex-col gap-2 mt-8">
        <div className="font-bold">탈퇴</div>
        <p className="m-0 text-sm text-ink-soft leading-relaxed">프로필, 사진, 로그인 계정이 바로 지워지고 되돌릴 수 없어요. 잠시 쉬는 것이라면 로그아웃만 해도 돼요.</p>
        <Button variant="danger" size="sm" className="self-start mt-1"
          onClick={() => { setConfirmText(''); setRemoveRoster(false); setError(null); setWithdrawOpen(true) }}>탈퇴하기</Button>
      </Card>

      <Modal open={optOutOpen} onClose={() => setOptOutOpen(false)} title="선택 항목 동의 거두기">
        <p className="text-ink-soft leading-relaxed">프로필 사진(이전 사진 포함), 전화, 직장, 직함, 분야, 소개, 링크가 바로 지워져요. 이름, 기수, 이메일과 쓴 글은 그대로예요.</p>
        <ErrorText error={error} />
        <Button variant="danger" className="mt-2 w-full" disabled={busy} onClick={() => setOptional(false)}>동의 거두고 지우기</Button>
      </Modal>

      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="프로필 변경 이력">
        {history.data?.length === 0 && <p className="text-muted">아직 변경 이력이 없어요.</p>}
        <ol className="m-0 p-0 list-none flex flex-col gap-3">
          {history.data?.map((h) => {
            const keys = diffKeys(h)
            if (!keys.length) return null
            return (
              <li key={h.id} className="bg-paper rounded-[16px] p-4">
                <div className="text-xs text-muted mb-2">{fmtAgo(h.changed_at)}{h.changed_by && h.changed_by !== me.id ? ' · 관리자가 변경' : ''}</div>
                {keys.map((k) => (
                  <div key={k} className="text-sm flex gap-2 items-center flex-wrap">
                    <b className="shrink-0">{LABELS[k]}</b>
                    {k === 'photo_path'
                      ? <>{h.old_data.photo_path && oldPhotos[h.old_data.photo_path] ? <img src={oldPhotos[h.old_data.photo_path]} alt="이전 사진" className="w-10 h-10 rounded-full object-cover" /> : '없음'} → 새 사진</>
                      : <span className="text-ink-soft break-all">{fmt((h.old_data as Record<string, unknown>)[k])} → {fmt((h.new_data as Record<string, unknown>)[k])}</span>}
                  </div>
                ))}
              </li>
            )
          })}
        </ol>
      </Modal>

      <Modal open={withdrawOpen} onClose={() => setWithdrawOpen(false)} title="탈퇴하기">
        <dl className="m-0 mb-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[15px] leading-relaxed">
          <dt className="font-bold whitespace-nowrap">바로 지워요</dt>
          <dd className="m-0 text-ink-soft">로그인 계정, 사진, 전화, 직장, 소개 같은 프로필. 되돌릴 수 없어요. 변경 이력은 30일 뒤 지워요.</dd>
          <dt className="font-bold whitespace-nowrap">남아요</dt>
          <dd className="m-0 text-ink-soft">{me.roster_id ? '동문 명단의 이름, 기수, 석사·박사 과정, 명단 이메일. 관리자만 볼 수 있어요. ' : ''}쓴 글과 댓글은 "탈퇴한 동문"으로 남아요.</dd>
        </dl>
        {me.roster_id && (
          <label className="flex items-start gap-2.5 mb-4 p-4 rounded-[12px] bg-sand cursor-pointer text-[15px]">
            <input type="checkbox" className="w-5 h-5 mt-0.5 accent-forest shrink-0" checked={removeRoster} onChange={(e) => setRemoveRoster(e.target.checked)} />
            <span>명단에 남는 정보도 지워 달라고 요청할게요
              <span className="block text-[13px] text-muted mt-0.5">관리자가 확인하고 지워요. 지운 뒤 다시 가입하려면 관리자 승인이 필요해요.</span></span>
          </label>
        )}
        <p className="m-0 mb-2 text-ink-soft">계속하려면 아래에 <b>탈퇴</b>라고 입력해 주세요.</p>
        <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} aria-label="확인 문구" />
        <ErrorText error={error} />
        <Button variant="danger" className="mt-4 w-full" disabled={confirmText !== '탈퇴' || busy}
          onClick={() => run(async () => { await members.withdraw(me.id, removeRoster); window.location.reload() })}>탈퇴하기</Button>
      </Modal>
    </div>
  )
}

function fmt(v: unknown): string {
  if (v === null || v === undefined || v === '') return '없음'
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? (x as LinkT).label || (x as LinkT).url : String(x))).join(', ') || '없음'
  if (typeof v === 'boolean') return v ? '예' : '아니요'
  return String(v).slice(0, 80)
}

