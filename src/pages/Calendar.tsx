import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { events } from '../lib/api'
import { useMe } from '../lib/session'
import { EventList } from '../components/EventList'
import { Button, Card, ErrorText, PageTitle, useAsync } from '../components/ui'

const DOW = ['일', '월', '화', '수', '목', '금', '토']

function kstParts(iso: string) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), day: d.getUTCDate() }
}

export function CalendarPage() {
  const me = useMe()
  const now = kstParts(new Date().toISOString())
  const [ym, setYm] = useState({ y: now.y, m: now.m })
  const [selected, setSelected] = useState<number | null>(null)
  const from = new Date(Date.UTC(ym.y, ym.m, 1) - 9 * 3600_000).toISOString()
  const to = new Date(Date.UTC(ym.y, ym.m + 1, 1) - 9 * 3600_000).toISOString()
  const { data, error } = useAsync(() => events.range(from, to), [from])
  const upcoming = useAsync(() => events.upcoming(10), [])

  const byDay = useMemo(() => {
    const m = new Map<number, number>()
    for (const e of data ?? []) { const p = kstParts(e.starts_at); m.set(p.day, (m.get(p.day) ?? 0) + 1) }
    return m
  }, [data])

  const firstDow = new Date(Date.UTC(ym.y, ym.m, 1)).getUTCDay()
  const days = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate()
  const cells = [...Array(firstDow).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const shift = (d: number) => { setSelected(null); setYm(({ y, m }) => { const t = new Date(Date.UTC(y, m + d, 1)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() } }) }
  const dayEvents = selected ? (data ?? []).filter((e) => kstParts(e.starts_at).day === selected) : null

  return (
    <div className="flex flex-wrap gap-7 items-start">
      <section className="flex-[1_1_420px]">
        <PageTitle action={<Link to="/events/new" className="no-underline"><Button>일정 등록</Button></Link>}>모임 일정</PageTitle>
        <Card>
          <div className="flex items-center justify-between mb-3">
            <Button variant="ghost" size="sm" aria-label="이전 달" onClick={() => shift(-1)}>‹</Button>
            <div className="font-display text-xl font-bold">{ym.y}년 {ym.m + 1}월</div>
            <Button variant="ghost" size="sm" aria-label="다음 달" onClick={() => shift(1)}>›</Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted mb-1">{DOW.map((d) => <div key={d}>{d}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => d === null ? <div key={i} /> : (
              <button key={i} onClick={() => setSelected(selected === d ? null : d)} aria-pressed={selected === d}
                className={`h-12 md:h-14 rounded-[12px] flex flex-col items-center justify-center text-sm cursor-pointer transition
                  ${selected === d ? 'bg-ink text-cream' : now.y === ym.y && now.m === ym.m && now.day === d ? 'bg-clay-soft text-clay-dark font-bold' : 'hover:bg-sand'}`}>
                {d}
                {byDay.get(d) && <span className={`w-1.5 h-1.5 rounded-full mt-0.5 ${selected === d ? 'bg-cream' : 'bg-clay'}`} aria-label={`일정 ${byDay.get(d)}개`} />}
              </button>
            ))}
          </div>
        </Card>
        <ErrorText error={error} />
        {dayEvents && <div className="mt-4"><h2 className="font-display text-lg">{ym.m + 1}월 {selected}일</h2><EventList items={dayEvents} /></div>}
      </section>
      <section className="flex-[1_1_360px]">
        <h2 className="font-display text-2xl mt-0 mb-4">다가오는 일정</h2>
        <EventList items={upcoming.data ?? []} />
        {me.role !== 'admin' && <p className="text-xs text-muted mt-3">전체 일정은 관리자가, 기수 일정은 같은 기수 동문이, 소모임 일정은 모임장이 등록해요.</p>}
      </section>
    </div>
  )
}
