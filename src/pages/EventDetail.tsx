import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { events, members } from '../lib/api'
import { useMe } from '../lib/session'
import { fmtDateTime, fmtTime } from '../lib/format'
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
  const [error, setError] = useState<unknown>(null)

  useEffect(() => { if (e) members.byIds((e.event_rsvps ?? []).map((r) => r.member_id)).then(setPeople).catch(() => {}) }, [e])
  if (loading) return <Spinner />
  if (!e) return <Empty>일정을 찾지 못했어요.</Empty>
  const mine = e.event_rsvps?.find((r) => r.member_id === me.id)?.status ?? null
  const count = (s: RsvpStatus) => e.event_rsvps?.filter((r) => r.status === s).length ?? 0
  const canEdit = e.created_by === me.id || me.role === 'admin'

  async function act(fn: () => Promise<void>) {
    setError(null)
    try { await fn(); reload() } catch (err) { setError(err) }
  }

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-4">
      <Link to={e.group_id ? `/groups/${e.group_id}` : '/calendar'}>← 일정으로</Link>
      <Card tone="forest" className="p-6 md:p-8">
        <div className="flex gap-1.5">{e.cohort && <Tag>{e.cohort}기 대상</Tag>}{e.group_id && <Tag>소모임 일정</Tag>}</div>
        <h1 className="m-0 mt-2 font-display font-extrabold text-[28px]">{e.title}</h1>
        <p className="mt-2 mb-0">{fmtDateTime(e.starts_at)}{e.ends_at ? ` ~ ${fmtTime(e.ends_at)}` : ''}</p>
        {e.location && <p className="mt-1 mb-0">{e.location}</p>}
        <div className="grid grid-cols-3 gap-2 mt-5">
          {RSVP.map((r) => (
            <button key={r.s} onClick={() => act(() => events.rsvp(e.id, me.id, mine === r.s ? null : r.s))} aria-pressed={mine === r.s}
              className={`h-12 rounded-[14px] cursor-pointer text-[15px] font-bold ${mine === r.s ? 'bg-coral-ink text-white' : 'bg-white/35 text-coral-ink hover:bg-white/60'}`}>
              {r.label} {count(r.s)}
            </button>
          ))}
        </div>
      </Card>
      <ErrorText error={error} />
      {e.description && <Card><p className="m-0 whitespace-pre-wrap leading-relaxed">{e.description}</p></Card>}
      <Card>
        <div className="font-bold mb-3">참석하는 동문 {count('yes')}명</div>
        <div className="flex flex-wrap gap-3">
          {e.event_rsvps?.filter((r) => r.status === 'yes').map((r) => {
            const p = people[r.member_id]
            return p && <Link key={r.member_id} to={`/members/${p.id}`} className="flex flex-col items-center gap-1 w-16 no-underline text-ink text-xs"><Avatar name={p.name} path={p.photo_path} size={48} />{p.name}</Link>
          })}
        </div>
      </Card>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => downloadIcs(e)}>내 캘린더에 추가</Button>
        {canEdit && <Link to={`/events/${e.id}/edit`} className="no-underline"><Button variant="outline">수정</Button></Link>}
        {canEdit && <Button variant="danger" onClick={() => { if (window.confirm('이 일정을 삭제할까요?')) act(async () => { await events.remove(e.id); nav('/calendar') }) }}>삭제</Button>}
      </div>
    </div>
  )
}
