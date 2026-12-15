import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { events, members, posts } from '../lib/api'
import { useMe } from '../lib/session'
import { fmtAgo, fmtDate, fmtTime } from '../lib/format'
import { BOARD_LABEL } from '../lib/types'
import { Avatar, Button, Empty, useAsync } from '../components/ui'
import { PasswordForm } from '../components/PasswordForm'
import { InstallCard } from '../components/InstallCard'
import { useHasPassword } from '../lib/session'

export function Home() {
  const me = useMe()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const recent = useAsync(() => members.recent(6), [])
  const upcoming = useAsync(() => events.upcoming(3), [])
  const latest = useAsync(() => posts.list({ limit: 5 }), [])
  const hasPassword = useHasPassword()
  const prefill = useAsync(() => members.myPrefill().catch(() => null), [])
  const [pwLater, setPwLater] = useState(() => localStorage.getItem('pw-prompt-later') === '1')
  const next = upcoming.data?.[0]
  const going = next?.event_rsvps?.filter((r) => r.status === 'yes').length ?? 0

  const [today] = useState(() => new Date(new Date().setHours(0, 0, 0, 0)))
  const daysLeft = next ? Math.max(0, Math.ceil((new Date(next.starts_at).setHours(0, 0, 0, 0) - today.getTime()) / 86400000)) : 0
  const tints = ['#FFF1E8', '#EEEBFF', '#E8F8EF', '#FFF7DC', '#FDEBF1', '#E8F3FF']
  const boardTone: Record<string, string> = { notice: '#FFD2C4', jobs: '#DCD6FF', free: '#C6EFD9', review: '#FFE9A8', family: '#FDD9E5' }
  const tile = 'rounded-[28px] p-6 md:p-7'

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
      {/* 인사 + 검색 */}
      <section className={`${tile} md:col-span-8 bg-night text-white flex flex-col gap-5 justify-between`}>
        <div>
          <div className="text-sm font-bold text-[#B9B4FF]">{today.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })}</div>
          <h1 className="m-0 mt-2 font-extrabold text-[28px] md:text-[40px] leading-tight">반가워요, {me.name}님.</h1>
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); nav(`/directory?q=${encodeURIComponent(q)}`) }}>
          <label className="flex-1 min-w-0 flex items-center gap-2.5 bg-night-soft rounded-[16px] px-4 md:px-5 h-14 text-[#A8A8B8]">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <span className="sr-only">동문 검색</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름, 회사, 직함으로 동문 찾기" className="border-0 outline-0 bg-transparent w-full text-base text-white placeholder:text-[#A8A8B8]" />
          </label>
          <button type="submit" className="shrink-0 h-14 px-5 md:px-6 rounded-[16px] bg-clay text-white font-bold cursor-pointer hover:bg-clay-dark">검색</button>
        </form>
      </section>

      {/* 다가오는 모임 */}
      <section className={`${tile} md:col-span-4 bg-coral text-coral-ink flex flex-col`}>
        <div className="text-sm font-bold">다가오는 모임</div>
        {next ? (
          <>
            <div className="font-extrabold text-[52px] md:text-[60px] leading-none mt-3 tracking-tighter">{daysLeft === 0 ? 'D-DAY' : `D-${daysLeft}`}</div>
            <div className="font-extrabold text-[21px] mt-2.5">{next.title}</div>
            <div className="text-sm mt-1">{fmtDate(next.starts_at)} · {next.location ?? '장소 미정'} · {fmtTime(next.starts_at)} · {going}명 참석</div>
            <Link to={`/events/${next.id}`} className="mt-auto pt-5 no-underline">
              <span className="block text-center bg-coral-ink text-white rounded-[14px] py-3.5 font-bold">참석 응답하기</span>
            </Link>
          </>
        ) : <div className="font-extrabold text-xl mt-3">예정된 모임이 없어요</div>}
      </section>

      {prefill.data && (
        <section className={`${tile} md:col-span-12 bg-butter flex flex-col md:flex-row md:items-center gap-3 justify-between`}>
          <div>
            <div className="font-extrabold text-lg">자기소개 자료에서 정리해 둔 내 정보가 있어요</div>
            <p className="m-0 mt-1 text-sm text-ink-soft">아직 아무에게도 보이지 않아요. 내 프로필에서 가져올 항목을 고르거나 지울 수 있어요.</p>
          </div>
          <Link to="/me" className="no-underline shrink-0"><span className="inline-block bg-ink text-white rounded-[14px] px-5 py-3 font-bold">확인하기</span></Link>
        </section>
      )}

      {!hasPassword && !pwLater && (
        <section className={`${tile} md:col-span-12 bg-butter flex flex-col gap-3`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-extrabold text-lg">비밀번호를 정해 두세요</div>
              <p className="m-0 mt-1 text-sm text-ink-soft">다음부터 메일 코드 없이 이메일과 비밀번호로 바로 들어올 수 있어요. 나중에 내 프로필에서도 정할 수 있어요.</p>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" onClick={() => { localStorage.setItem('pw-prompt-later', '1'); setPwLater(true) }}>나중에</Button>
          </div>
          <div className="max-w-[420px]"><PasswordForm submitLabel="비밀번호 정하기" /></div>
        </section>
      )}

      <InstallCard className="md:col-span-12" />

      {/* 요즘 소식이 있는 동문 */}
      <section className={`${tile} md:col-span-8 bg-paper`}>
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="m-0 font-extrabold text-[21px]">요즘 소식이 있는 동문</h2>
          <Link to="/directory" className="text-sm font-bold">전체 보기</Link>
        </div>
        {recent.data && recent.data.length === 0 && <Empty>아직 가입한 동문이 없어요.</Empty>}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {recent.data?.map((m, i) => (
            <Link key={m.id} to={`/members/${m.id}`} className="no-underline text-ink hover:text-ink">
              <article className="rounded-[20px] px-2 py-4 flex flex-col items-center text-center gap-1 h-full hover:-translate-y-0.5 transition" style={{ background: tints[i % tints.length] }}>
                <Avatar name={m.name} path={m.photo_path} size={58} />
                <div className="font-extrabold text-[15px] mt-1.5">{m.name}</div>
                <div className="text-xs text-ink-soft truncate max-w-full">{m.cohort}기{m.company ? ` · ${m.company}` : ''}</div>
                <div className="text-[11px] font-bold bg-paper rounded-full px-2 py-0.5 mt-1 whitespace-nowrap">{fmtAgo(m.updated_at)}</div>
              </article>
            </Link>
          ))}
        </div>
      </section>

      {/* 이어지는 일정 */}
      <section className={`${tile} md:col-span-4 bg-lilac flex flex-col gap-2.5`}>
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 font-extrabold text-[21px]">이어지는 일정</h2>
          <Link to="/calendar" className="text-sm font-bold">달력</Link>
        </div>
        {upcoming.data && upcoming.data.length > 1 ? upcoming.data.slice(1).map((e) => (
          <Link key={e.id} to={`/events/${e.id}`} className="no-underline text-ink hover:text-ink">
            <div className="bg-paper rounded-[16px] px-4 py-3.5 flex gap-3 items-center">
              <span className="font-extrabold text-clay-dark shrink-0">{fmtDate(e.starts_at)}</span>
              <span className="text-sm truncate">{e.title}</span>
            </div>
          </Link>
        )) : <p className="m-0 text-sm text-ink-soft">다음 일정이 생기면 여기에 보여요.</p>}
      </section>

      {/* 새 이야기 */}
      <section className={`${tile} md:col-span-8 bg-paper`}>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="m-0 font-extrabold text-[21px]">새 이야기</h2>
          <Link to="/board" className="text-sm font-bold">전체 보기</Link>
        </div>
        <div className="flex flex-col gap-1.5">
          {latest.data?.length === 0 && <Empty>첫 이야기를 남겨 보세요.</Empty>}
          {latest.data?.map((p) => (
            <Link key={p.id} to={`/posts/${p.id}`} className="no-underline text-ink hover:text-ink">
              <div className="flex items-center gap-3 rounded-[14px] bg-sand px-3.5 py-3 hover:bg-clay-soft transition">
                <span className="text-xs font-extrabold rounded-lg px-2.5 py-1 shrink-0" style={{ background: boardTone[p.board] ?? '#EEEBFF' }}>{BOARD_LABEL[p.board]}</span>
                <span className="flex-1 truncate font-medium">{p.pinned && <b className="text-coral-ink mr-1">고정</b>}{p.title}</span>
                <span className="text-sm text-muted shrink-0">{fmtAgo(p.created_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 프로필 */}
      <section className={`${tile} md:col-span-4 bg-mint flex flex-col`}>
        <h2 className="m-0 font-extrabold text-[21px]">내 프로필을 최신으로</h2>
        <p className="text-sm text-[#1F3B2C] mt-2 mb-5">직장이나 연구 분야가 바뀌었다면 알려 주세요.</p>
        <Link to="/me" className="mt-auto self-start no-underline"><Button variant="dark">프로필 수정</Button></Link>
      </section>
    </div>
  )
}
