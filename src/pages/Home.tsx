import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { events, members, posts } from '../lib/api'
import { useMe } from '../lib/session'
import { fmtAgo, fmtDate, fmtTime } from '../lib/format'
import { BOARD_LABEL } from '../lib/types'
import { Avatar, Button, Card, Empty, Tag, useAsync } from '../components/ui'
import { PasswordForm } from '../components/PasswordForm'
import { useHasPassword } from '../lib/session'

export function Home() {
  const me = useMe()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const recent = useAsync(() => members.recent(6), [])
  const upcoming = useAsync(() => events.upcoming(3), [])
  const latest = useAsync(() => posts.list({ limit: 5 }), [])
  const hasPassword = useHasPassword()
  const [pwLater, setPwLater] = useState(() => localStorage.getItem('pw-prompt-later') === '1')
  const next = upcoming.data?.[0]
  const going = next?.event_rsvps?.filter((r) => r.status === 'yes').length ?? 0

  return (
    <div className="flex flex-col gap-7">
      <section className="bg-sand rounded-[24px] p-6 md:p-8 flex flex-wrap gap-6 items-center justify-between">
        <div className="flex-[1_1_420px]">
          <h1 className="m-0 font-display text-[26px] md:text-[34px] leading-snug">반가워요, {me.name}님.</h1>
          <p className="mt-2 text-[15px] md:text-base text-ink-soft">
            {next ? <>다음 모임은 {fmtDate(next.starts_at)} {next.title}이에요.</> : '오늘도 동문들의 소식을 둘러보세요.'}
          </p>
        </div>
        <form className="flex-[0_1_380px] w-full" onSubmit={(e) => { e.preventDefault(); nav(`/directory?q=${encodeURIComponent(q)}`) }}>
          <label className="flex items-center gap-2.5 bg-paper rounded-full px-5 h-14 text-muted">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <span className="sr-only">동문 검색</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름, 회사, 직함으로 찾기" className="border-0 outline-0 bg-transparent w-full text-base text-ink" />
          </label>
        </form>
      </section>

      {!hasPassword && !pwLater && (
        <Card className="flex flex-col gap-3 border border-line">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-bold">비밀번호를 정해 두세요</div>
              <p className="m-0 mt-1 text-sm text-ink-soft">다음부터 메일 코드 없이 이메일과 비밀번호로 바로 들어올 수 있어요. 나중에 내 프로필에서도 정할 수 있어요.</p>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" onClick={() => { localStorage.setItem('pw-prompt-later', '1'); setPwLater(true) }}>나중에</Button>
          </div>
          <div className="max-w-[420px]"><PasswordForm submitLabel="비밀번호 정하기" /></div>
        </Card>
      )}

      <div className="flex flex-wrap gap-7 items-start">
        <section className="flex-[999_1_560px] min-w-0">
          <div className="flex items-baseline justify-between mb-3.5">
            <h2 className="m-0 font-display text-2xl">요즘 소식이 있는 동문</h2>
            <Link to="/directory" className="text-sm">명부 전체 보기</Link>
          </div>
          {recent.data && recent.data.length === 0 && <Empty>아직 가입한 동문이 없어요.</Empty>}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {recent.data?.map((m) => (
              <Link key={m.id} to={`/members/${m.id}`} className="no-underline text-ink">
                <article className="bg-paper rounded-[20px] p-5 flex flex-col items-center text-center gap-1.5 h-full hover:shadow-sm transition">
                  <Avatar name={m.name} path={m.photo_path} size={72} />
                  <div className="text-[17px] font-bold mt-1.5">{m.name}</div>
                  <div className="text-sm text-muted">{m.cohort}기{m.company ? ` · ${m.company}` : ''}</div>
                  <div className="text-[13px] text-clay-dark bg-clay-soft rounded-full px-2.5 py-1 mt-1">{fmtAgo(m.updated_at)} 프로필 업데이트</div>
                </article>
              </Link>
            ))}
          </div>

          <div className="flex items-baseline justify-between mt-8 mb-3.5">
            <h2 className="m-0 font-display text-2xl">새 이야기</h2>
            <Link to="/board" className="text-sm">이야기 전체 보기</Link>
          </div>
          <div className="flex flex-col gap-3">
            {latest.data?.length === 0 && <Empty>첫 이야기를 남겨 보세요.</Empty>}
            {latest.data?.map((p) => (
              <Link key={p.id} to={`/posts/${p.id}`} className="no-underline text-ink">
                <Card className="flex items-center gap-3 hover:shadow-sm transition">
                  <Tag tone={p.board === 'notice' ? 'clay' : 'sand'}>{BOARD_LABEL[p.board]}</Tag>
                  <span className="flex-1 truncate">{p.pinned && <b className="text-clay-dark mr-1">고정</b>}{p.title}</span>
                  <span className="text-sm text-muted shrink-0">{fmtAgo(p.created_at)}</span>
                </Card>
              </Link>
            ))}
          </div>
        </section>

        <aside className="flex-[1_1_300px] flex flex-col gap-4">
          <Card tone="forest" className="p-6">
            <div className="text-sm opacity-85">다가오는 모임</div>
            {next ? (
              <>
                <div className="font-display text-[22px] font-bold mt-1.5">{fmtDate(next.starts_at)}<br />{next.title}</div>
                <div className="text-sm mt-2">{next.location ?? '장소 미정'} · {fmtTime(next.starts_at)} · {going}명 참석</div>
                <Link to={`/events/${next.id}`} className="no-underline">
                  <Button variant="light" className="mt-4 w-full">자세히 보고 응답하기</Button>
                </Link>
              </>
            ) : <div className="font-display text-xl mt-1.5">예정된 모임이 없어요</div>}
          </Card>
          {upcoming.data && upcoming.data.length > 1 && (
            <Card>
              <div className="font-bold mb-2">이어지는 일정</div>
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {upcoming.data.slice(1).map((e) => (
                  <li key={e.id}><Link to={`/events/${e.id}`}>{fmtDate(e.starts_at)} · {e.title}</Link></li>
                ))}
              </ul>
            </Card>
          )}
          <Card tone="sand">
            <div className="font-bold">내 프로필을 최신으로</div>
            <p className="text-sm text-ink-soft mt-1 mb-3">직장이나 연구 분야가 바뀌었다면 알려 주세요.</p>
            <Link to="/me" className="no-underline"><Button variant="outline">프로필 수정</Button></Link>
          </Card>
        </aside>
      </div>
    </div>
  )
}
