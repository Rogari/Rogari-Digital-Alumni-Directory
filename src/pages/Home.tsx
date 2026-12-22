import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { IconSearch } from '@tabler/icons-react'
import { events, members, posts } from '../lib/api'
import { useMe } from '../lib/session'
import { fmtAgo, fmtDate, fmtPrograms, fmtTime } from '../lib/format'
import { BOARD_LABEL, FIELD_OPTIONS, type Post } from '../lib/types'
import { Avatar, Button, Empty, ErrorText, Tag, useAsync } from '../components/ui'
import { PasswordForm } from '../components/PasswordForm'
import { CohortRooms } from '../components/CohortRooms'
import { InstallCard } from '../components/InstallCard'
import { useHasPassword } from '../lib/session'

// 꼭 볼 소식: 고정 공지와 최근 2주 안의 경조사만 올려요. (DESIGN.md 4절 Alert banner)
const FAMILY_DAYS = 14
function isMustSee(p: Post) {
  return p.pinned || (p.board === 'family' && Date.now() - new Date(p.created_at).getTime() < FAMILY_DAYS * 86400000)
}
const isNews = (p: Post) => p.board === 'notice' || p.board === 'family'

export function Home() {
  const me = useMe()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const recent = useAsync(() => members.recent(6), [])
  const upcoming = useAsync(() => events.upcoming(3), [])
  const latest = useAsync(() => posts.list({ limit: 20 }), [])
  const hasPassword = useHasPassword()
  const prefill = useAsync(() => members.myPrefill().catch(() => null), [])
  const [pwLater, setPwLater] = useState(() => localStorage.getItem('pw-prompt-later') === '1')
  const next = upcoming.data?.[0]
  const going = next?.event_rsvps?.filter((r) => r.status === 'yes').length ?? 0
  const mustSee = (latest.data ?? []).filter(isMustSee).slice(0, 3)
  // 새 소식은 꼭 볼 소식에 나온 글도 빼지 않아요. 빼면 글이 있는데도 목록이 비어 보여요. (목록은 고정 글이 먼저라 최신순으로 다시 놓아요)
  const news = [...(latest.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)

  const [today] = useState(() => new Date(new Date().setHours(0, 0, 0, 0)))
  const daysLeft = next ? Math.max(0, Math.ceil((new Date(next.starts_at).setHours(0, 0, 0, 0) - today.getTime()) / 86400000)) : 0
  const box = 'rounded-[16px] p-5 md:p-7'
  const h2 = 'm-0 font-display font-bold text-[19px] md:text-[21px]'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* ① 꼭 볼 소식 */}
      {mustSee.length > 0 && (
        <section aria-labelledby="must-see" className="lg:col-span-3 rounded-[16px] bg-peach border border-coral-line px-4 md:px-5 py-2 flex flex-col md:flex-row md:items-center gap-x-6">
          <h2 id="must-see" className="m-0 py-2 font-sans text-[15px] font-bold text-coral-ink shrink-0">꼭 볼 소식 {mustSee.length}</h2>
          <ul className="m-0 p-0 list-none flex flex-col md:flex-row md:flex-wrap gap-x-6 min-w-0">
            {mustSee.map((p) => (
              <li key={p.id} className="min-w-0">
                <Link to={`/posts/${p.id}`} className="min-h-11 flex items-center gap-2.5 no-underline text-ink hover:text-clay-dark">
                  <Tag tone="coral">{BOARD_LABEL[p.board]}</Tag>
                  <span className="truncate">{p.title}{p.pinned && ' (고정)'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ② 인사 + 검색 */}
      <section className={`${box} lg:col-span-2 bg-paper flex flex-col gap-5`}>
        <div>
          <div className="text-sm text-muted">{today.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })}</div>
          <h1 className="m-0 mt-1.5 text-[23px] md:text-[30px]">반가워요, {me.name}님. 누구를 찾으세요?</h1>
        </div>
        <form className="flex gap-2" role="search" onSubmit={(e) => { e.preventDefault(); nav(q.trim() ? `/directory?q=${encodeURIComponent(q.trim())}` : '/directory') }}>
          <label className="flex-1 min-w-0 flex items-center gap-2.5 bg-paper border-[1.5px] border-line-strong focus-within:border-clay rounded-[12px] px-4 h-14 text-muted">
            <IconSearch size={20} stroke={2} aria-hidden="true" />
            <span className="sr-only">동문 검색</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름, 회사, 연구 분야" className="border-0 outline-0 bg-transparent w-full text-base text-ink placeholder:text-muted" />
          </label>
          <Button type="submit" size="lg" className="shrink-0">찾기</Button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-full sm:w-auto text-sm text-muted mr-1">이름을 몰라도 골라서 찾기</span>
          {FIELD_OPTIONS.slice(0, 4).map((f) => (
            <Link key={f} to={`/directory?field=${encodeURIComponent(f)}`} className="no-underline inline-flex items-center h-11 px-4 rounded-full bg-cream text-sm text-ink-soft hover:bg-sand hover:text-ink">{f}</Link>
          ))}
          <Link to="/directory?mentor=1" className="no-underline inline-flex items-center h-11 px-4 rounded-full bg-cream text-sm text-ink-soft hover:bg-sand hover:text-ink">멘토 가능</Link>
          {me.cohort && <Link to={`/directory?cohort=${me.cohort}`} className="no-underline inline-flex items-center h-11 px-4 rounded-full bg-cream text-sm text-ink-soft hover:bg-sand hover:text-ink">우리 기수</Link>}
        </div>
      </section>

      {/* ② 다가오는 모임 */}
      <section className={`${box} bg-night text-white flex flex-col`}>
        <h2 className="m-0 font-sans text-sm font-bold text-night-muted">다가오는 모임</h2>
        {next ? (
          <Link to={`/events/${next.id}`} className="group flex-1 flex flex-col no-underline text-white hover:text-white">
            <div className="font-display font-bold text-[40px] md:text-[60px] leading-none mt-3">{daysLeft === 0 ? 'D-DAY' : `D-${daysLeft}`}</div>
            <div className="font-display font-bold text-[21px] mt-3">{next.title}</div>
            <div className="text-[15px] mt-1 text-night-muted">{fmtDate(next.starts_at)} {fmtTime(next.starts_at)}, {next.location ?? '장소 미정'}</div>
            <div className="text-[15px] text-night-muted">{going}명 참석 예정</div>
            <div className="mt-auto pt-5">
              <span className="flex items-center justify-center h-13 bg-paper text-ink rounded-[12px] font-bold group-hover:bg-sand">참석 응답하기</span>
            </div>
          </Link>
        ) : <p className="m-0 mt-3 font-bold text-[19px]">예정된 모임이 없어요</p>}
        {upcoming.data && upcoming.data.length > 1 && (
          <ul className="m-0 mt-5 p-0 list-none flex flex-col border-t border-night-soft">
            {upcoming.data.slice(1).map((e) => (
              <li key={e.id}>
                <Link to={`/events/${e.id}`} className="min-h-11 flex gap-3 items-center no-underline text-white hover:text-white border-b border-night-soft">
                  <span className="font-bold shrink-0">{fmtDate(e.starts_at)}</span>
                  <span className="text-sm truncate text-night-muted">{e.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CohortRooms className="lg:col-span-3" mineOnly />

      {prefill.data && (
        <section className={`${box} lg:col-span-3 bg-sand flex flex-col md:flex-row md:items-center gap-3 justify-between`}>
          <div>
            <h2 className={h2}>자기소개 자료에서 정리해 둔 내 정보가 있어요</h2>
            <p className="m-0 mt-1 text-sm text-ink-soft">아직 아무에게도 보이지 않아요. 내 프로필에서 가져올 항목을 고르거나 지울 수 있어요.</p>
          </div>
          <Link to="/me" className="no-underline shrink-0"><span className="inline-flex items-center h-11 bg-clay text-on-clay rounded-[12px] px-5 font-bold hover:bg-clay-dark">확인하기</span></Link>
        </section>
      )}

      {!hasPassword && !pwLater && (
        <section className={`${box} lg:col-span-3 bg-sand flex flex-col gap-3`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className={h2}>비밀번호를 정해 두세요</h2>
              <p className="m-0 mt-1 text-sm text-ink-soft">다음부터 메일 코드 없이 이메일과 비밀번호로 바로 들어올 수 있어요. 나중에 내 프로필에서도 정할 수 있어요.</p>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" onClick={() => { localStorage.setItem('pw-prompt-later', '1'); setPwLater(true) }}>나중에</Button>
          </div>
          <div className="max-w-[420px]"><PasswordForm submitLabel="비밀번호 정하기" /></div>
        </section>
      )}

      <InstallCard className="lg:col-span-3" />

      {/* ③ 최근 프로필을 고친 동문 */}
      <section className={`${box} lg:col-span-2 bg-paper`}>
        <div className="flex items-baseline justify-between mb-4">
          <h2 className={h2}>최근 프로필을 고친 동문</h2>
          <Link to="/directory" className="text-sm font-bold min-h-11 inline-flex items-center">명부 전체</Link>
        </div>
        {recent.data && recent.data.length === 0 && <Empty>아직 가입한 동문이 없어요.</Empty>}
        <ul className="m-0 p-0 list-none grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-3 gap-y-5">
          {recent.data?.map((m) => (
            <li key={m.id}>
              <Link to={`/members/${m.id}`} className="no-underline text-ink hover:text-clay-dark flex flex-col items-center text-center gap-1 rounded-[12px] py-2">
                <Avatar name={m.name} path={m.photo_path} size={60} />
                <span className="font-bold text-[15px] mt-1.5">{m.name}</span>
                <span className="text-[13px] text-ink-soft truncate max-w-full">{fmtPrograms(m.programs, m.cohort)}{m.company ? `, ${m.company}` : ''}</span>
                <span className="text-xs text-muted">{fmtAgo(m.updated_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ③ 내 명함 */}
      <section className={`${box} bg-paper flex flex-col`}>
        <h2 className={h2}>내 명함</h2>
        <p className="m-0 text-[15px] text-ink-soft mt-2 mb-5">모임에서 QR을 보여 주면 동문이 바로 내 프로필을 열어요. 직장이나 연구 분야가 바뀌었다면 프로필도 고쳐 주세요.</p>
        <div className="mt-auto flex flex-wrap gap-2">
          <Link to="/me?card=1" className="no-underline"><span className="inline-flex items-center h-11 px-5 rounded-[12px] bg-clay text-on-clay font-bold hover:bg-clay-dark">명함 열기</span></Link>
          <Link to="/me" className="no-underline"><span className="inline-flex items-center h-11 px-5 rounded-[12px] border border-line-strong bg-paper text-ink font-bold hover:bg-sand">프로필 고치기</span></Link>
        </div>
      </section>

      {/* ④ 새 소식 */}
      <section className={`${box} lg:col-span-2 bg-paper`}>
        <div className="flex items-baseline justify-between mb-2">
          <h2 className={h2}>새 소식</h2>
          <Link to="/board" className="text-sm font-bold min-h-11 inline-flex items-center">전체 보기</Link>
        </div>
        <ErrorText error={latest.error} />
        {latest.data && news.length === 0 && <Empty>첫 이야기를 남겨 보세요.</Empty>}
        <ul className="m-0 p-0 list-none flex flex-col">
          {news.map((p) => (
            <li key={p.id} className="border-t border-line first:border-t-0">
              <Link to={`/posts/${p.id}`} className="no-underline text-ink hover:text-clay-dark flex items-center gap-3 min-h-13 py-2">
                <span className={`text-[13px] font-bold w-16 shrink-0 ${isNews(p) ? 'text-coral' : 'text-muted'}`}>{BOARD_LABEL[p.board]}</span>
                <span className="flex-1 truncate">{p.title}</span>
                <span className="text-sm text-muted shrink-0">{fmtAgo(p.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ④ 받을 알림 */}
      <section className={`${box} bg-sand flex flex-col`}>
        <h2 className={h2}>받을 알림</h2>
        <p className="m-0 text-[15px] text-ink-soft mt-2 mb-5">단톡방과 겹치지 않게 필요한 것만 골라요. 공지, 경조사, 모임 소식을 종류별로 켜고 끌 수 있어요.</p>
        <Link to="/me" className="mt-auto self-start no-underline"><span className="inline-flex items-center h-11 px-5 rounded-[12px] border border-line-strong bg-paper text-ink font-bold hover:bg-sand">알림 고르기</span></Link>
      </section>
    </div>
  )
}
