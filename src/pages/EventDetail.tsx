import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { events, groups, members } from '../lib/api'
import { useMe } from '../lib/session'
import { fmtDateTime, fmtTime } from '../lib/format'
import { RichText } from '../components/RichText'
import { downloadIcs } from '../lib/ics'
import type { DirectoryEntry, RsvpStatus } from '../lib/types'
import { Avatar, Button, Card, Empty, ErrorText, Spinner, Tag, useAsync } from '../components/ui'

const RSVP: { s: RsvpStatus; label: string }[] = [{ s: 'yes', label: '참석' }, { s: 'maybe', label: '미정' }, { s: 'no', label: '불참' }]

export function EventDetail() {
  const id = Number(useParams().id)
  const me = useMe()
  const nav = useNavigate()
  const { data: e, loading, reload } = useAsync(() => events.get(id), [id])
  const [people, setPeople] = useState<Record<string, DirectoryEntry>>({})
  const [groupMembers, setGroupMembers] = useState<string[] | null>(null)
  const [leaderId, setLeaderId] = useState<string | null>(null)
  const [closed, setClosed] = useState(false)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    if (!e) return
    let alive = true
    ;(async () => {
      // 소모임 일정이면 아직 답하지 않은 멤버도 보여 줘요.
      const g = e.group_id ? await groups.get(e.group_id) : null
      const gm = g ? (g.group_members ?? []).filter((m) => m.active).map((m) => m.member_id) : null
      const ppl = await members.byIds([...(e.event_rsvps ?? []).map((r) => r.member_id), ...(gm ?? [])])
      if (alive) { setGroupMembers(gm); setLeaderId(g?.leader_id ?? null); setClosed(g?.status === 'closed'); setPeople(ppl) }
    })().catch(() => {})
    return () => { alive = false }
  }, [e])
  if (loading) return <Spinner />
  if (!e) return <Empty>일정을 찾지 못했어요.</Empty>
  const mine = e.event_rsvps?.find((r) => r.member_id === me.id)?.status ?? null
  const count = (s: RsvpStatus) => e.event_rsvps?.filter((r) => r.status === s).length ?? 0
  const canEdit = e.created_by === me.id || me.role === 'admin' || (!!e.group_id && leaderId === me.id)
  const answered = new Set(e.event_rsvps?.map((r) => r.member_id))
  const lists: { key: string; label: string; ids: string[] }[] = [
    ...RSVP.map((r) => ({ key: r.s, label: r.label, ids: (e.event_rsvps ?? []).filter((x) => x.status === r.s).map((x) => x.member_id) })),
    ...(groupMembers ? [{ key: 'none', label: '아직 응답 안 함', ids: groupMembers.filter((m) => !answered.has(m)) }] : []),
  ]

  async function act(fn: () => Promise<void>) {
    setError(null)
    try { await fn(); reload() } catch (err) { setError(err) }
  }

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-4">
      <Link to={e.group_id ? `/groups/${e.group_id}` : '/calendar'}>← 일정으로</Link>
      <Card tone="night" className="p-6 md:p-8">
        <div className="flex gap-1.5">{e.cohort && <Tag>{e.cohort}기 대상</Tag>}{e.group_id && <Tag>소모임 일정</Tag>}</div>
        <h1 className="m-0 mt-2 font-display font-bold text-[30px]">{e.title}</h1>
        <p className="mt-2 mb-0">{fmtDateTime(e.starts_at)}{e.ends_at ? ` ~ ${fmtTime(e.ends_at)}` : ''}</p>
        {e.location && <p className="mt-1 mb-0">{e.location}</p>}
        <div className="grid grid-cols-3 gap-2 mt-5">
          {RSVP.map((r) => (
            <button key={r.s} disabled={closed} onClick={() => act(() => events.rsvp(e.id, me.id, mine === r.s ? null : r.s))} aria-pressed={mine === r.s}
              className={`h-12 rounded-[12px] cursor-pointer disabled:cursor-not-allowed text-[15px] font-bold ${mine === r.s ? 'bg-paper text-ink' : 'bg-night-soft text-white hover:bg-paper/20'}`}>
              {r.label} {count(r.s)}
            </button>
          ))}
        </div>
        {closed && <p className="mt-3 mb-0 text-sm">닫은 소모임의 일정이라 응답을 바꿀 수 없어요.</p>}
      </Card>
      <ErrorText error={error} />
      {e.description && <Card><p className="m-0 whitespace-pre-wrap leading-relaxed"><RichText text={e.description} /></p></Card>}
      <Card className="flex flex-col gap-5">
        {lists.filter((l) => l.key === 'yes' || l.key === 'no' || l.ids.length > 0).map((l) => (
          <section key={l.key}>
            <h2 className="m-0 mb-3 text-base font-bold">{l.label} {l.ids.length}명</h2>
            {l.ids.length === 0 ? <p className="m-0 text-sm text-muted">아직 없어요.</p> : (
              <div className="flex flex-wrap gap-3">
                {l.ids.map((uid) => {
                  const p = people[uid]
                  return p && <Link key={uid} to={`/members/${p.id}`} className="flex flex-col items-center gap-1 w-16 no-underline text-ink text-xs text-center"><Avatar name={p.name} path={p.photo_path} size={48} />{p.name}</Link>
                })}
              </div>
            )}
          </section>
        ))}
      </Card>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => downloadIcs(e)}>내 캘린더에 추가</Button>
        {canEdit && <Link to={`/events/${e.id}/edit`} className="no-underline"><Button variant="outline">수정</Button></Link>}
        {canEdit && <Button variant="danger" onClick={() => { if (window.confirm('이 일정을 삭제할까요?')) act(async () => { await events.remove(e.id); nav('/calendar') }) }}>삭제</Button>}
      </div>
    </div>
  )
}
