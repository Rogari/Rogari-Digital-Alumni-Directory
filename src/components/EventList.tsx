import { Link } from 'react-router-dom'
import { fmtDate, fmtTime } from '../lib/format'
import type { CalendarEvent } from '../lib/types'
import { Empty, Tag } from './ui'

export function EventList({ items }: { items: CalendarEvent[] }) {
  if (!items.length) return <Empty>예정된 일정이 없어요.</Empty>
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-3">
      {items.map((e) => {
        const d = new Date(e.starts_at)
        const going = e.event_rsvps?.filter((r) => r.status === 'yes').length ?? 0
        return (
          <li key={e.id}>
            <Link to={`/events/${e.id}`} className="no-underline text-ink">
              <article className="bg-paper rounded-[24px] p-4 flex items-center gap-4 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(22,22,29,0.08)] transition">
                <div className="w-14 h-14 rounded-2xl bg-sand flex flex-col items-center justify-center shrink-0">
                  <span className="text-[11px] text-muted">{d.toLocaleDateString('ko-KR', { month: 'short', timeZone: 'Asia/Seoul' })}</span>
                  <span className="font-display text-xl font-bold leading-none">{d.toLocaleDateString('ko-KR', { day: 'numeric', timeZone: 'Asia/Seoul' }).replace('일', '')}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{e.title}</div>
                  <div className="text-sm text-muted truncate">{fmtDate(e.starts_at)} {fmtTime(e.starts_at)}{e.location ? ` · ${e.location}` : ''}</div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  {e.cohort && <Tag>{e.cohort}기</Tag>}
                  {e.group_id && <Tag tone="forest">소모임</Tag>}
                  <span className="text-xs text-forest">{going}명 참석</span>
                </div>
              </article>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
