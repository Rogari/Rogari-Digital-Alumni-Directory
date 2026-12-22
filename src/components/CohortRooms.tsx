import { Link } from 'react-router-dom'
import { members } from '../lib/api'
import { useMe } from '../lib/session'
import { COHORTS } from '../lib/types'
import { useAsync } from './ui'

/** 내 기수 방으로 가는 띠. 관리자에게는 다른 기수 방도 보여요(mineOnly 면 내 방만). */
export function CohortRooms({ className = '', mineOnly = false }: { className?: string; mineOnly?: boolean }) {
  const me = useMe()
  const { data } = useAsync(() => members.myCohorts(me.id), [me.id])
  const mine = data ?? []
  const others = me.role === 'admin' && !mineOnly && data ? COHORTS.filter((c) => !mine.includes(c)) : []
  if (!mine.length && !others.length) return null
  return (
    <section aria-labelledby="cohort-rooms" className={`rounded-[16px] p-5 md:p-7 bg-paper flex flex-col gap-4 ${className}`}>
      <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div>
          <h2 id="cohort-rooms" className="m-0 font-display font-bold text-[19px] md:text-[21px]">우리 기수 방</h2>
          <p className="m-0 mt-1 text-sm text-ink-soft">같은 기수끼리만 글과 사진을 나눠요. 가입 신청 없이 바로 들어가요.</p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {mine.map((c) => (
            <Link key={c} to={`/cohorts/${c}`} className="no-underline inline-flex items-center h-11 px-5 rounded-[12px] bg-clay text-on-clay hover:text-on-clay font-bold hover:bg-clay-dark">{c}기 방</Link>
          ))}
        </div>
      </div>
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <span className="text-sm text-muted mr-1">다른 기수 방 (관리자만 보여요)</span>
          {others.map((c) => (
            <Link key={c} to={`/cohorts/${c}`} className="no-underline inline-flex items-center h-11 px-4 rounded-full bg-cream text-sm text-ink-soft hover:bg-sand hover:text-ink">{c}기</Link>
          ))}
        </div>
      )}
    </section>
  )
}
