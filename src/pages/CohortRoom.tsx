import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { events, members, posts } from '../lib/api'
import { useMe } from '../lib/session'
import { fmtPrograms } from '../lib/format'
import { EventList } from '../components/EventList'
import { PostList } from '../components/PostList'
import { Avatar, Button, Card, Empty, ErrorText, Spinner, useAsync } from '../components/ui'

const TABS = [{ t: 'posts', label: '글과 사진' }, { t: 'events', label: '일정' }, { t: 'members', label: '동문' }] as const

/** 기수 방: 그 기수를 다닌 승인 회원이 자동으로 들어가요. 누가 볼 수 있는지는 DB(0011)가 지켜요. */
export function CohortRoom() {
  const n = Number(useParams().n)
  const me = useMe()
  const mine = useAsync(() => members.myCohorts(me.id), [me.id])
  const isMember = mine.data?.includes(n) ?? false
  const canView = Number.isInteger(n) && n > 0 && (isMember || me.role === 'admin')
  const [tab, setTab] = useState<(typeof TABS)[number]['t']>('posts')
  const postList = useAsync(() => (canView ? posts.list({ cohort: n }) : Promise.resolve([])), [n, canView])
  const eventList = useAsync(() => (canView ? events.upcoming(20, { cohort: n }) : Promise.resolve([])), [n, canView])
  const people = useAsync(() => (canView ? members.directory({ cohort: n }) : Promise.resolve([])), [n, canView])

  if (mine.loading) return <Spinner />
  if (mine.error) return <ErrorText error={mine.error} />
  if (!canView) return <Empty>이 방은 같은 기수 동문만 볼 수 있어요.</Empty>

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-4">
      <Link to="/groups">← 소모임</Link>
      <Card tone="sand" className="p-6">
        <h1 className="m-0 font-display text-[28px]">{n}기 방</h1>
        <p className="mt-2 mb-0 text-ink-soft">{n}기 동문만 글, 사진, 댓글을 볼 수 있어요. 신고 처리를 위해 관리자도 볼 수 있어요.</p>
        {people.data && <p className="mt-2 mb-0 text-sm text-muted">가입한 동문 {people.data.length}명</p>}
      </Card>
      <div className="flex gap-1.5">
        {TABS.map(({ t, label }) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}
            className={`h-11 px-4 rounded-full cursor-pointer ${tab === t ? 'bg-ink text-cream' : 'text-ink-soft hover:bg-sand'}`}>{label}</button>
        ))}
      </div>
      {!isMember && <p className="m-0 text-sm text-muted">관리자로 보고 있어요. 글은 {n}기 동문만 쓸 수 있어요.</p>}
      {tab === 'posts' && (
        <>
          {isMember && <Link to={`/posts/new?cohort=${n}`} className="no-underline self-end"><Button size="sm">글쓰기</Button></Link>}
          <ErrorText error={postList.error} />
          {postList.loading ? <Spinner /> : !postList.error && <PostList posts={postList.data ?? []} />}
        </>
      )}
      {tab === 'events' && (
        <>
          <Link to={`/events/new?cohort=${n}`} className="no-underline self-end"><Button size="sm">일정 등록</Button></Link>
          <ErrorText error={eventList.error} />
          {eventList.loading ? <Spinner /> : !eventList.error && <EventList items={eventList.data ?? []} />}
          <p className="m-0 text-xs text-muted">기수 일정은 다른 기수 동문의 모임 일정에도 보여요.</p>
        </>
      )}
      {tab === 'members' && (
        <>
          <ErrorText error={people.error} />
          {people.loading ? <Spinner /> : !people.error && (people.data?.length ? (
            <Card className="flex flex-col gap-3">
              {people.data.map((p) => (
                <Link key={p.id} to={`/members/${p.id}`} className="flex items-center gap-3 min-h-11 no-underline text-ink">
                  <Avatar name={p.name} path={p.photo_path} size={36} />
                  <span className="font-bold">{p.name}</span>
                  <span className="text-sm text-muted">{fmtPrograms(p.programs, p.cohort)}</span>
                </Link>
              ))}
            </Card>
          ) : <Empty>아직 가입한 {n}기 동문이 없어요.</Empty>)}
        </>
      )}
    </div>
  )
}
