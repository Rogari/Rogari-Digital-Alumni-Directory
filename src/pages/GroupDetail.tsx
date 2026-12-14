import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { events, groups, members, posts } from '../lib/api'
import { useMe } from '../lib/session'
import { EventList } from '../components/EventList'
import { PostList } from '../components/PostList'
import { Avatar, Button, Card, Empty, ErrorText, Field, Input, Modal, Select, Spinner, Tag, Textarea, useAsync } from '../components/ui'

export function GroupDetail() {
  const id = Number(useParams().id)
  const me = useMe()
  const g = useAsync(async () => {
    const group = await groups.get(id)
    const people = await members.byIds(group?.group_members?.map((m) => m.member_id) ?? [])
    return { group, people }
  }, [id])
  const [tab, setTab] = useState<'posts' | 'events' | 'members'>('posts')
  const group = g.data?.group
  const mine = group?.group_members?.find((m) => m.member_id === me.id)
  const isMember = !!mine?.active || me.role === 'admin'
  const isLeader = group?.leader_id === me.id
  const postList = useAsync(() => (isMember ? posts.list({ groupId: id }) : Promise.resolve([])), [id, isMember])
  const eventList = useAsync(() => (isMember ? events.upcoming(20, id) : Promise.resolve([])), [id, isMember])
  const [error, setError] = useState<unknown>(null)
  const [edit, setEdit] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', join_policy: 'open' as 'open' | 'approval' })

  if (g.loading) return <Spinner />
  if (!group) return <Empty>소모임을 찾지 못했어요.</Empty>
  const active = group.group_members?.filter((m) => m.active) ?? []
  const waiting = group.group_members?.filter((m) => !m.active) ?? []
  const name = (uid: string) => g.data?.people[uid]?.name ?? '동문'

  async function act(fn: () => Promise<void>) {
    setError(null)
    try { await fn(); g.reload() } catch (e) { setError(e) }
  }

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-4">
      <Link to="/groups">← 소모임</Link>
      <Card tone="sand" className="p-6">
        <div className="flex items-start gap-3 flex-wrap">
          <div className="flex-1">
            <h1 className="m-0 font-display text-[28px]">{group.name}</h1>
            <p className="mt-2 mb-0 text-ink-soft whitespace-pre-wrap">{group.description}</p>
            <p className="mt-2 mb-0 text-sm text-muted">모임장 {group.leader_id ? name(group.leader_id) : '-'} · {active.length}명 · {group.join_policy === 'open' ? '바로 가입' : '모임장 승인 후 가입'}</p>
          </div>
          <div className="flex gap-2">
            {isLeader && <Button variant="outline" size="sm" onClick={() => { setForm({ name: group.name, description: group.description ?? '', join_policy: group.join_policy }); setEdit(true) }}>관리</Button>}
            {!mine && <Button onClick={() => act(() => groups.join(id, me.id, group.join_policy))}>{group.join_policy === 'open' ? '가입하기' : '가입 신청'}</Button>}
            {mine && !mine.active && <Tag>승인 대기 중</Tag>}
            {mine && !isLeader && <Button variant="ghost" size="sm" onClick={() => { if (window.confirm('소모임에서 나갈까요?')) act(() => groups.leave(id, me.id)) }}>{mine.active ? '탈퇴' : '신청 취소'}</Button>}
          </div>
        </div>
      </Card>
      <ErrorText error={error} />

      {!isMember ? <Empty>가입하면 소모임 게시판과 일정을 볼 수 있어요.</Empty> : (
        <>
          <div className="flex gap-1.5">
            {(['posts', 'events', 'members'] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}
                className={`h-10 px-4 rounded-full cursor-pointer ${tab === t ? 'bg-ink text-cream' : 'text-ink-soft hover:bg-sand'}`}>
                {t === 'posts' ? '게시판' : t === 'events' ? '일정' : `멤버${waiting.length && isLeader ? ` (대기 ${waiting.length})` : ''}`}
              </button>
            ))}
          </div>
          {tab === 'posts' && (
            <>
              <Link to={`/posts/new?group=${id}`} className="no-underline self-end"><Button size="sm">글쓰기</Button></Link>
              <PostList posts={postList.data ?? []} />
            </>
          )}
          {tab === 'events' && (
            <>
              {isLeader && <Link to={`/events/new?group=${id}`} className="no-underline self-end"><Button size="sm">일정 등록</Button></Link>}
              <EventList items={eventList.data ?? []} />
            </>
          )}
          {tab === 'members' && (
            <Card className="flex flex-col gap-3">
              {isLeader && waiting.length > 0 && (
                <div className="flex flex-col gap-2 pb-3 border-b border-line">
                  <div className="font-bold text-sm">가입 신청</div>
                  {waiting.map((m) => (
                    <div key={m.member_id} className="flex items-center gap-3">
                      <Avatar name={name(m.member_id)} path={g.data?.people[m.member_id]?.photo_path} size={36} />
                      <span className="flex-1">{name(m.member_id)}</span>
                      <Button size="sm" variant="forest" onClick={() => act(() => groups.approve(id, m.member_id))}>승인</Button>
                      <Button size="sm" variant="ghost" onClick={() => act(() => groups.leave(id, m.member_id))}>거절</Button>
                    </div>
                  ))}
                </div>
              )}
              {active.map((m) => (
                <div key={m.member_id} className="flex items-center gap-3">
                  <Avatar name={name(m.member_id)} path={g.data?.people[m.member_id]?.photo_path} size={36} />
                  <Link to={`/members/${m.member_id}`} className="flex-1">{name(m.member_id)}</Link>
                  {m.member_id === group.leader_id && <Tag tone="clay">모임장</Tag>}
                  {isLeader && m.member_id !== me.id && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`${name(m.member_id)}님에게 모임장을 넘길까요?`)) act(() => groups.update(id, { leader_id: m.member_id })) }}>모임장 넘기기</Button>
                      <Button size="sm" variant="ghost" onClick={() => { if (window.confirm('내보낼까요?')) act(() => groups.leave(id, m.member_id)) }}>내보내기</Button>
                    </>
                  )}
                </div>
              ))}
            </Card>
          )}
        </>
      )}

      <Modal open={edit} onClose={() => setEdit(false)} title="소모임 관리">
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); act(async () => { await groups.update(id, form); setEdit(false) }) }}>
          <Field label="이름"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="소개"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="가입 방식">
            <Select value={form.join_policy} onChange={(e) => setForm({ ...form, join_policy: e.target.value as 'open' | 'approval' })}>
              <option value="open">누구나 바로 가입</option>
              <option value="approval">모임장이 승인</option>
            </Select>
          </Field>
          <Button>저장</Button>
        </form>
      </Modal>
    </div>
  )
}
