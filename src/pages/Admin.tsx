import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { admin, groups } from '../lib/api'
import { useMe } from '../lib/session'
import { AdminFaculty } from './AdminFaculty'
import { CloseGroupModal, DeleteGroupModal } from '../components/GroupActions'
import { fmtAgo, fmtBytes } from '../lib/format'
import { plainText } from '../lib/richtext'
import { COHORTS, DEGREE_LABEL, type Degree, type Enrollment, type Group, type Member, type RosterEntry } from '../lib/types'
import { Button, Card, Chip, Empty, ErrorText, Input, Modal, PageTitle, Select, Spinner, Tag, Textarea, useAsync } from '../components/ui'

type Tab = 'pending' | 'roster' | 'members' | 'faculty' | 'reports' | 'groups' | 'usage' | 'logs'
const TABS: { t: Tab; label: string }[] = [
  { t: 'pending', label: '가입 승인' }, { t: 'roster', label: '명단·초대' }, { t: 'members', label: '회원' }, { t: 'faculty', label: '교수진' },
  { t: 'reports', label: '신고' }, { t: 'groups', label: '소모임' }, { t: 'usage', label: '사용량' }, { t: 'logs', label: '관리 기록' },
]

function useRun() {
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return { error, busy, run }
}

export function Admin() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>(() => TABS.find(({ t }) => t === params.get('tab'))?.t ?? 'pending')   // 알림에서 바로 열 때
  const usage = useAsync(() => admin.usage(), [])
  const removals = useAsync(() => admin.removalRequests().catch(() => 0), [])
  return (
    <div>
      <PageTitle sub="가입 승인, 신고 처리, 무료 사용량을 확인해요">관리자</PageTitle>
      <div className="flex flex-wrap gap-1.5 mb-5">
        {TABS.map(({ t, label }) => (
          <Chip key={t} active={tab === t} onClick={() => setTab(t)}>
            {label}
            {t === 'pending' && !!usage.data?.pending_count && <span className="ml-1.5 text-xs">{usage.data.pending_count}</span>}
            {t === 'roster' && !!removals.data && <span className="ml-1.5 text-xs">{removals.data}</span>}
            {t === 'reports' && !!usage.data?.open_reports && <span className="ml-1.5 text-xs">{usage.data.open_reports}</span>}
          </Chip>
        ))}
      </div>
      {tab === 'pending' && <Pending onChange={usage.reload} />}
      {tab === 'roster' && <Roster onChange={removals.reload} />}
      {tab === 'members' && <Members />}
      {tab === 'faculty' && <AdminFaculty />}
      {tab === 'reports' && <Reports onChange={usage.reload} />}
      {tab === 'groups' && <GroupAdmin />}
      {tab === 'usage' && <UsageView />}
      {tab === 'logs' && <Logs />}
    </div>
  )
}

function Pending({ onChange }: { onChange: () => void }) {
  const list = useAsync(async () => ({ members: await admin.members('pending'), roster: await admin.roster() }), [])
  const [pick, setPick] = useState<Record<string, string>>({})
  const { error, busy, run } = useRun()
  if (list.loading) return <Spinner />
  const free = list.data!.roster.filter((r) => !r.claimed_by)
  const rows = list.data!.members.filter((m) => m.consent_at)
  if (!rows.length) return <Empty>승인을 기다리는 사람이 없어요.</Empty>
  const byCohort = new Map<number, Member[]>()
  for (const m of rows) byCohort.set(m.cohort ?? 0, [...(byCohort.get(m.cohort ?? 0) ?? []), m])

  return (
    <div className="flex flex-col gap-5">
      <ErrorText error={error} />
      {[...byCohort.entries()].sort((a, b) => a[0] - b[0]).map(([c, ms]) => (
        <section key={c}>
          <h2 className="font-display text-xl mt-0 mb-2">{c ? `${c}기` : '기수 미입력'} <span className="text-base text-muted">{ms.length}명</span></h2>
          <div className="flex flex-col gap-3">
            {ms.map((m) => {
              const candidates = free.filter((r) => r.cohort === m.cohort)
              const guess = candidates.find((r) => r.name.replace(/\s/g, '') === m.name.replace(/\s/g, ''))
              const chosen = pick[m.id] ?? (guess ? String(guess.id) : '')
              return (
                <Card key={m.id} className="flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="font-bold">{m.name} <span className="text-sm text-muted font-normal">{m.email}</span></div>
                    {m.request_note ? <p className="m-0 mt-1 text-sm text-ink-soft">메모: {m.request_note}</p> : <p className="m-0 mt-1 text-xs text-muted">본인 확인 진행 중 (메모 없음)</p>}
                    <div className="text-xs text-muted mt-1">{fmtAgo(m.created_at)} 가입</div>
                  </div>
                  <Select aria-label="명단 연결" className="md:w-56" value={chosen} onChange={(e) => setPick({ ...pick, [m.id]: e.target.value })}>
                    <option value="">명단에 연결하지 않음</option>
                    {candidates.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.cohort}기)</option>)}
                  </Select>
                  <div className="flex gap-2">
                    <Button variant="forest" disabled={busy} onClick={() => run(async () => { await admin.setStatus(m.id, 'approved', chosen ? Number(chosen) : null); list.reload(); onChange() })}>승인</Button>
                    <Button variant="outline" disabled={busy} onClick={() => run(async () => { await admin.setStatus(m.id, 'rejected'); list.reload(); onChange() })}>거절</Button>
                  </div>
                </Card>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

function parseCsv(text: string) {
  const rows: { name: string; cohort: number; email: string | null }[] = []
  const bad: string[] = []
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim()
    if (!t || /^(이름|name)/i.test(t)) continue
    const [name, cohort, email] = t.split(/[,\t]/).map((x) => x?.trim())
    const c = Number(String(cohort).replace(/기$/, ''))
    if (!name || !Number.isInteger(c) || c < 1) { bad.push(t); continue }
    rows.push({ name, cohort: c, email: email ? email.toLowerCase() : null })
  }
  return { rows, bad }
}

function Roster({ onChange }: { onChange: () => void }) {
  const list = useAsync(() => admin.roster(), [])
  const invites = useAsync(() => admin.invites(), [])
  // 과정(석사·박사, 기수). 한 사람이 석사 2기·박사 4기처럼 여러 과정을 가질 수 있어요.
  const progs = useAsync(() => admin.enrollments().catch(() => [] as Enrollment[]), [])
  const progsOf = (id: number) => (progs.data ?? []).filter((e) => e.roster_id === id)
  const [csv, setCsv] = useState('')
  const [cohort, setCohort] = useState<number | 0>(0)
  const [invite, setInvite] = useState<{ code: string; who: string } | null>(null)
  const { error, busy, run } = useRun()
  const parsed = useMemo(() => parseCsv(csv), [csv])
  const shown = (list.data ?? []).filter((r) => !cohort || r.cohort === cohort || progsOf(r.id).some((e) => e.cohort === cohort))
  const rosterName = (id: number | null) => list.data?.find((r) => r.id === id)?.name ?? '명단 없음'

  async function addRows() {
    await run(async () => {
      // 서버는 어느 이메일이 겹쳤는지 알려 주지 않아서, 넣기 전에 찾아 알려 줘요.
      const seen = new Set((list.data ?? []).map((r) => r.email?.toLowerCase()))
      const dup = parsed.rows.filter((r) => r.email && (seen.has(r.email) || !seen.add(r.email)))
      if (dup.length) throw new Error(`이메일이 이미 명단에 있거나 두 번 적혀 있어요: ${dup.map((r) => `${r.name} ${r.email}`).join(', ')}. 고친 뒤 다시 눌러 주세요. 아직 아무도 추가하지 않았어요`)
      await admin.addRoster(parsed.rows); setCsv(''); list.reload()
    })
  }

  const requests = (list.data ?? []).filter((r) => r.removal_requested_at && !r.claimed_by)
  const remove = (r: RosterEntry) => {
    if (!window.confirm(`${r.cohort}기 ${r.name}님의 이름, 기수, 과정, 이메일과 자기소개 자료를 명단에서 완전히 지울까요? 되돌릴 수 없어요.`)) return
    run(async () => { await admin.removeRoster(r.id); list.reload(); progs.reload(); invites.reload(); onChange() })
  }

  async function makeInvite(r: RosterEntry | null) {
    await run(async () => {
      const code = await admin.createInvite(r?.id ?? null, r ? `${r.cohort}기 ${r.name}` : '명단 없이 초대')
      setInvite({ code, who: r ? `${r.cohort}기 ${r.name}` : '명단에 없는 동문' })
      invites.reload()
    })
  }

  return (
    <div className="flex flex-col gap-5">
      {requests.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="m-0 font-display text-xl">정보 삭제 요청 {requests.length}명</h2>
          <p className="m-0 text-sm text-muted">탈퇴하면서 명단에서도 지워 달라고 한 분들이에요. 요청받은 날부터 10일 안에 지워 주세요.</p>
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2">
                <span className="flex-1 min-w-0"><b>{r.name}</b> <span className="text-sm text-muted">{r.cohort}기 · {fmtAgo(r.removal_requested_at!)} 요청</span></span>
                <Button size="sm" variant="danger" disabled={busy} onClick={() => remove(r)}>명단에서 지우기</Button>
              </li>
            ))}
          </ul>
          <ErrorText error={error} />
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <h2 className="m-0 font-display text-xl">명단 추가</h2>
        <p className="m-0 text-sm text-muted">한 줄에 한 명씩 <b>이름, 기수, 이메일</b> 순서로 붙여 넣으세요. 엑셀에서 세 열을 복사해 붙여 넣어도 돼요. 이메일이 명단과 같은 동문은 로그인하자마자 자동 승인돼요.</p>
        <Textarea value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={'홍길동, 1, hong@example.com\n김영희, 2, kim@example.com'} className="font-mono text-sm min-h-36" />
        {csv && <p className="m-0 text-sm">{parsed.rows.length}명 인식{parsed.bad.length ? `, ${parsed.bad.length}줄은 형식이 맞지 않아 건너뜀` : ''}</p>}
        <ErrorText error={error} />
        <Button className="self-start" disabled={busy || !parsed.rows.length} onClick={addRows}>명단에 추가</Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 font-display text-xl flex-1">명단 {shown.length}명</h2>
          <Select aria-label="기수 선택" className="!w-32" value={cohort} onChange={(e) => setCohort(Number(e.target.value))}>
            <option value={0}>전체 기수</option>
            {COHORTS.map((c) => <option key={c} value={c}>{c}기</option>)}
          </Select>
          <Button variant="outline" size="sm" onClick={() => makeInvite(null)}>명단 없이 초대 코드</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead><tr className="text-left text-muted"><th className="py-2 pr-3">기수</th><th className="pr-3">이름</th><th className="pr-3">과정</th><th className="pr-3">이메일</th><th className="pr-3">상태</th><th /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="py-2 pr-3">{r.cohort}기</td>
                  <td className="pr-3">{r.name}</td>
                  <td className="pr-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {progsOf(r.id).map((e) => (
                        <span key={e.id} className="inline-flex items-center gap-0.5">
                          <button type="button" title="눌러서 석사·박사 바꾸기" className="cursor-pointer bg-transparent border-0 p-0"
                            onClick={() => run(async () => { await admin.setEnrollmentDegree(e.id, e.degree === 'phd' ? 'master' : 'phd'); progs.reload() })}>
                            <Tag>{DEGREE_LABEL[e.degree]} {e.cohort}기</Tag>
                          </button>
                          {e.note && <span className="text-xs text-muted" title={e.note}>확인 필요</span>}
                          {progsOf(r.id).length > 1 && <button type="button" aria-label={`${DEGREE_LABEL[e.degree]} ${e.cohort}기 지우기`} className="cursor-pointer bg-transparent border-0 text-muted hover:text-ink px-1"
                            onClick={() => { if (window.confirm(`${r.name}님의 ${DEGREE_LABEL[e.degree]} ${e.cohort}기 과정을 지울까요?`)) run(async () => { await admin.removeEnrollment(e.id); progs.reload(); list.reload() }) }}>×</button>}
                        </span>
                      ))}
                      <Select aria-label={`${r.name}님 과정 추가`} className="!w-28 !h-9 !py-1 text-sm" value=""
                        onChange={(ev) => { const [d, c] = ev.target.value.split(':'); if (d) run(async () => { await admin.addEnrollment(r, Number(c), d as Degree); progs.reload(); list.reload() }) }}>
                        <option value="">+ 과정</option>
                        {COHORTS.flatMap((c) => (['master', 'phd'] as const).map((d) => <option key={`${d}${c}`} value={`${d}:${c}`}>{DEGREE_LABEL[d]} {c}기</option>))}
                      </Select>
                    </div>
                  </td>
                  <td className="pr-3 text-muted">{r.email ?? '-'}</td>
                  <td className="pr-3">{r.claimed_by ? <Tag tone="forest">가입함</Tag> : <Tag>{r.withdrawn_at ? '탈퇴' : '미가입'}{r.preview_hidden ? ' · 숨김' : ''}</Tag>}</td>
                  <td className="text-right whitespace-nowrap">
                    {!r.claimed_by && <Button size="sm" variant="ghost" title="가입 전 미리 보기에서 이름·사진을 숨기거나 다시 보여요"
                      onClick={() => run(async () => { await admin.setPreviewHidden(r.id, !r.preview_hidden); list.reload() })}>{r.preview_hidden ? '미리 보기 켜기' : '미리 보기 숨김'}</Button>}
                    {!r.claimed_by && <Button size="sm" variant="ghost" onClick={() => makeInvite(r)}>초대 코드</Button>}
                    {!r.claimed_by && <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(r)}>삭제</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="m-0 mb-3 font-display text-xl">최근 초대 코드</h2>
        {invites.data?.length === 0 && <p className="text-muted text-sm m-0">아직 만든 코드가 없어요.</p>}
        <ul className="m-0 p-0 list-none flex flex-col gap-2 text-sm">
          {invites.data?.map((i) => (
            <li key={i.id} className="flex flex-wrap gap-2 items-center">
              <span className="flex-1">{i.note ?? rosterName(i.roster_id)}</span>
              <span className="text-muted">{fmtAgo(i.created_at)} 발급</span>
              {i.used_at ? <Tag tone="forest">사용됨</Tag> : new Date(i.expires_at) < new Date() ? <Tag>만료</Tag> : <Tag tone="forest">유효 (~{new Date(i.expires_at).toLocaleDateString('ko-KR')})</Tag>}
            </li>
          ))}
        </ul>
      </Card>

      <Modal open={!!invite} onClose={() => setInvite(null)} title="초대 코드를 만들었어요">
        {invite && (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-ink-soft">{invite.who}님에게 카카오톡으로 보내 주세요. 이 코드는 지금 한 번만 보여요. 1회용이고 7일 뒤 만료돼요.</p>
            <div className="font-mono text-3xl text-center tracking-widest bg-paper rounded-[16px] py-5 select-all">{invite.code}</div>
            <Button onClick={() => navigator.clipboard?.writeText(`인공지능학과 동문 사이트 초대 코드: ${invite.code}\n${window.location.origin}${import.meta.env.BASE_URL}\n로그인 후 '초대 코드 입력'에 넣어 주세요. (7일 안에 1회 사용)`)}>안내 문구와 함께 복사</Button>
          </div>
        )}
      </Modal>
    </div>
  )
}

function Members() {
  const me = useMe()
  const list = useAsync(() => admin.members(), [])
  const [q, setQ] = useState('')
  const { error, busy, run } = useRun()
  const rows = (list.data ?? []).filter((m) => m.status !== 'pending' && (!q || m.name.includes(q) || (m.email ?? '').includes(q)))
  return (
    <Card className="flex flex-col gap-3">
      <Input placeholder="이름, 이메일 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="회원 검색" />
      <ErrorText error={error} />
      {list.loading ? <Spinner /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead><tr className="text-left text-muted"><th className="py-2 pr-3">이름</th><th className="pr-3">기수</th><th className="pr-3">확인 방법</th><th className="pr-3">상태</th><th className="pr-3">역할</th></tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className="border-t border-line">
                  <td className="py-2 pr-3"><Link to={`/members/${m.id}`}>{m.name || '(이름 없음)'}</Link><div className="text-xs text-muted">{m.email}</div></td>
                  <td className="pr-3">{m.cohort ?? '-'}기</td>
                  <td className="pr-3 text-muted">{m.verified_via ?? '-'}</td>
                  <td className="pr-3">
                    <select aria-label="상태" disabled={busy || m.id === me.id} value={m.status} className="rounded-full border border-line-strong bg-cream h-9 px-2"
                      onChange={(e) => run(async () => { await admin.setStatus(m.id, e.target.value as Member['status']); list.reload() })}>
                      <option value="approved">승인</option><option value="suspended">정지</option><option value="rejected">거절</option>
                    </select>
                  </td>
                  <td className="pr-3">
                    <select aria-label="역할" disabled={busy} value={m.role} className="rounded-full border border-line-strong bg-cream h-9 px-2"
                      onChange={(e) => { if (window.confirm(`${m.name}님의 역할을 바꿀까요?`)) run(async () => { await admin.setRole(m.id, e.target.value as Member['role']); list.reload() }) }}>
                      <option value="member">회원</option><option value="admin">관리자</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted m-0">모임장은 소모임 화면에서 넘길 수 있어요. 관리자는 최소 2명을 두세요.</p>
    </Card>
  )
}

function Reports({ onChange }: { onChange: () => void }) {
  const list = useAsync(async () => {
    const rs = await admin.reports()
    const targets = await Promise.all([...rs.filter((r) => r.status === 'open'), ...rs.filter((r) => r.status !== 'open').slice(0, 20)].map(async (r) => [`${r.target_type}:${r.target_id}`, await admin.reportTarget(r.target_type, r.target_id)] as const))
    return { rs, targets: Object.fromEntries(targets) }
  }, [])
  const { error, busy, run } = useRun()
  if (list.loading) return <Spinner />
  const open = list.data!.rs.filter((r) => r.status === 'open')
  const done = list.data!.rs.filter((r) => r.status !== 'open').slice(0, 20)
  return (
    <div className="flex flex-col gap-3">
      <ErrorText error={error} />
      {open.length === 0 && <Empty>처리할 신고가 없어요.</Empty>}
      {open.map((r) => {
        const t = list.data!.targets[`${r.target_type}:${r.target_id}`]
        const postId = r.target_type === 'post' ? r.target_id : t?.post_id
        return (
          <Card key={r.id} className="flex flex-col gap-2">
            <div className="flex items-center gap-2"><Tag tone="clay">{r.target_type === 'post' ? '글' : '댓글'}</Tag><span className="text-sm text-muted">{fmtAgo(r.created_at)}</span></div>
            <div className="text-sm">신고 사유: {r.reason}</div>
            <div className="bg-cream rounded-[12px] p-3 text-sm text-ink-soft">{t ? <>{t.title && <b>{t.title} </b>}{plainText(t.body).slice(0, 300)}</> : '이미 삭제된 내용이에요.'}</div>
            <div className="flex gap-2">
              {postId && <Link to={`/posts/${postId}`} className="no-underline"><Button size="sm" variant="ghost">원문 보기</Button></Link>}
              <Button size="sm" variant="danger" disabled={busy} onClick={() => run(async () => { await admin.handleReport(r.id, true); list.reload(); onChange() })}>숨기기</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => { await admin.handleReport(r.id, false); list.reload(); onChange() })}>문제없음</Button>
            </div>
          </Card>
        )
      })}
      {done.length > 0 && (
        <Card className="flex flex-col gap-2 mt-3">
          <div className="font-bold">최근 처리한 신고 {done.length}건</div>
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5 text-sm">
            {done.map((r) => {
              const postId = r.target_type === 'post' ? r.target_id : list.data!.targets[`${r.target_type}:${r.target_id}`]?.post_id
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-2">
                  <Tag>{r.status === 'resolved' ? '숨김' : '문제없음'}</Tag>
                  <span className="flex-1 min-w-0 text-ink-soft">{r.reason}</span>
                  {postId ? <Link to={`/posts/${postId}`}>원문 보기</Link> : <span className="text-muted">삭제됨</span>}
                </li>
              )
            })}
          </ul>
          <p className="m-0 text-xs text-muted">숨긴 글과 댓글은 원문 화면에서 '다시 보이기'로 되돌릴 수 있어요.</p>
        </Card>
      )}
    </div>
  )
}

function GroupAdmin() {
  const list = useAsync(() => groups.list(), [])
  const { error, busy, run } = useRun()
  const [closing, setClosing] = useState<Group | null>(null)
  const [deleting, setDeleting] = useState<Group | null>(null)
  if (list.loading && !list.data) return <Spinner />
  const by = (...s: Group['status'][]) => (list.data ?? []).filter((g) => s.includes(g.status))
  const pending = by('pending')
  const active = by('active')
  const ended = by('closed', 'rejected')
  const setStatus = (g: Group, s: Group['status']) => run(async () => { await admin.setGroupStatus(g.id, s); list.reload() })
  const row = (g: Group, actions: ReactNode, tag?: ReactNode) => (
    <Card key={g.id} className="flex flex-col md:flex-row md:items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="font-bold flex items-center gap-2"><Link to={`/groups/${g.id}`}>{g.name}</Link>{tag}</div>
        <p className="m-0 text-sm text-ink-soft">{g.description}</p>
        {g.status !== 'pending' && <div className="text-xs text-muted mt-1">멤버 {g.group_members?.filter((m) => m.active).length ?? 0}명</div>}
      </div>
      <div className="flex gap-2">{actions}</div>
    </Card>
  )
  return (
    <div className="flex flex-col gap-6">
      <ErrorText error={error ?? list.error} />
      <section className="flex flex-col gap-3">
        <h2 className="m-0 font-display text-xl">개설 승인 대기</h2>
        {pending.length === 0 && <Empty>승인을 기다리는 소모임이 없어요.</Empty>}
        {pending.map((g) => row(g, <>
          <Button variant="forest" disabled={busy} onClick={() => setStatus(g, 'active')}>승인</Button>
          <Button variant="outline" disabled={busy} onClick={() => setStatus(g, 'rejected')}>거절</Button>
        </>))}
      </section>
      {active.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 font-display text-xl">운영 중 <span className="text-base text-muted">{active.length}개</span></h2>
          {active.map((g) => row(g, <Button variant="outline" size="sm" disabled={busy} onClick={() => setClosing(g)}>닫기</Button>))}
        </section>
      )}
      {ended.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 font-display text-xl">닫거나 거절한 소모임 <span className="text-base text-muted">{ended.length}개</span></h2>
          {ended.map((g) => row(g, <>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => { if (window.confirm(g.status === 'closed' ? `${g.name} 소모임을 다시 열까요?` : `거절한 ${g.name} 소모임을 승인할까요?`)) setStatus(g, 'active') }}>{g.status === 'closed' ? '다시 열기' : '승인'}</Button>
            <Button variant="danger" size="sm" disabled={busy} onClick={() => setDeleting(g)}>완전히 삭제</Button>
          </>, <Tag>{g.status === 'closed' ? '닫음' : '거절'}</Tag>))}
        </section>
      )}
      {closing && <CloseGroupModal group={closing} onClose={() => setClosing(null)} onDone={() => { setClosing(null); list.reload() }} />}
      {deleting && <DeleteGroupModal group={deleting} onClose={() => setDeleting(null)} onDone={() => { setDeleting(null); list.reload() }} />}
    </div>
  )
}

const LIMITS = { db: 500 * 1024 * 1024, storage: 1024 * 1024 * 1024 }

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, (used / limit) * 100)
  const level = pct >= 90 ? 'danger' : pct >= 70 ? 'warn' : 'ok'
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex justify-between items-baseline"><span className="font-bold">{label}</span><span className="text-sm text-muted">{fmtBytes(used)} / {fmtBytes(limit)}</span></div>
      <div className="h-3 rounded-full bg-sand overflow-hidden" role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full rounded-full ${level === 'danger' ? 'bg-red-700' : level === 'warn' ? 'bg-clay' : 'bg-forest'}`} style={{ width: `${Math.max(pct, 1)}%` }} />
      </div>
      <div className={`text-sm ${level === 'danger' ? 'text-red-700 font-bold' : level === 'warn' ? 'text-clay-dark font-bold' : 'text-muted'}`}>
        {pct.toFixed(1)}% 사용{level === 'danger' ? ' · 90%를 넘었어요. Supabase Pro 전환이나 정리가 필요해요' : level === 'warn' ? ' · 70%를 넘었어요. 사용량을 지켜봐 주세요' : ''}
      </div>
    </Card>
  )
}

function UsageView() {
  const { data, loading, error } = useAsync(() => admin.usage(), [])
  if (loading) return <Spinner />
  if (!data) return <ErrorText error={error} />
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <Meter label="데이터베이스" used={data.db_bytes} limit={LIMITS.db} />
      <Meter label="사진 저장소" used={data.storage_bytes} limit={LIMITS.storage} />
      <Card><div className="font-bold">승인 회원</div><div className="font-display text-3xl mt-1">{data.member_count}명</div></Card>
      <Card><div className="font-bold">승인 대기 · 열린 신고</div><div className="font-display text-3xl mt-1">{data.pending_count} · {data.open_reports}</div></Card>
      <Card><div className="font-bold">알림 받는 기기 · 오늘 보낸 알림 메일</div><div className="font-display text-3xl mt-1">{data.push_devices ?? 0}대 · {data.emails_today ?? 0}통</div><div className="text-xs text-muted mt-1">알림 메일은 하루 400통까지 보내요(Gmail 무료 한도 500통 중 로그인 코드 몫을 남겨 둬요).</div></Card>
      <Card tone="sand" className="md:col-span-2 text-sm leading-relaxed">
        무료 플랜 한도: DB 500MB, 사진 1GB, 월 전송량 5GB. 전송량은 여기서 셀 수 없어서 Supabase 대시보드의 Usage 화면에서 확인해 주세요. 한도를 넘으면 요금이 나오는 대신 새 업로드가 막혀요.
      </Card>
    </div>
  )
}

const ACTION: Record<string, string> = {
  set_status: '회원 상태 변경', set_role: '역할 변경', create_invite: '초대 코드 발급', hide_content: '신고 내용 숨김',
  dismiss_report: '신고 기각', unhide_content: '숨긴 내용 다시 보이기', set_group_status: '소모임 상태 변경', close_group: '소모임 닫기', delete_group: '소모임 삭제', withdraw: '회원 탈퇴', remove_roster: '명단에서 삭제', faculty_consent_request: '교수님 동의 메일', faculty_consent_agreed: '교수님 동의', faculty_consent_declined: '교수님 거절', faculty_consent_withdrawn: '교수님 동의 철회',
}

function Logs() {
  const { data, loading } = useAsync(async () => {
    const logs = await admin.logs()
    const ms = await admin.members()
    return { logs, names: Object.fromEntries(ms.map((m) => [m.id, m.name])) }
  }, [])
  if (loading) return <Spinner />
  return (
    <Card>
      <ul className="m-0 p-0 list-none flex flex-col gap-2 text-sm">
        {data?.logs.map((l) => (
          <li key={l.id} className="flex flex-wrap gap-2 border-b border-line pb-2">
            <span className="text-muted w-24 shrink-0">{fmtAgo(l.created_at)}</span>
            <b>{(l.actor_id && data.names[l.actor_id]) || '탈퇴 회원'}</b>
            <span>{ACTION[l.action] ?? l.action}</span>
            <span className="text-muted">{l.target && data.names[l.target] ? data.names[l.target] : l.target} {Object.keys(l.detail).length ? JSON.stringify(l.detail) : ''}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

