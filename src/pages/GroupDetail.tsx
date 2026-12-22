import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { admin, events, groups, members, posts } from '../lib/api'
import type { DirectoryEntry } from '../lib/types'
import { useMe } from '../lib/session'
import { EventList } from '../components/EventList'
import { PostList } from '../components/PostList'
import { CloseGroupModal, DeleteGroupModal } from '../components/GroupActions'
import { Avatar, Button, Card, Empty, ErrorText, Field, Input, Modal, Select, Spinner, Tag, Textarea, useAsync } from '../components/ui'

export function GroupDetail() {
  const id = Number(useParams().id)
  const me = useMe()
  const nav = useNavigate()
  const g = useAsync(async () => {
    const [group, invites] = await Promise.all([groups.get(id), groups.invites(id)])
    const people = await members.byIds([...(group?.group_members?.map((m) => m.member_id) ?? []), ...invites.map((i) => i.member_id)])
    return { group, invites, people }
  }, [id])
  const [tab, setTab] = useState<'posts' | 'events' | 'members'>('posts')
  const group = g.data?.group
  const mine = group?.group_members?.find((m) => m.member_id === me.id)
  const isMember = !!mine?.active || me.role === 'admin'
  const isLeader = group?.leader_id === me.id
  const isAdmin = me.role === 'admin'
  const postList = useAsync(() => (isMember ? posts.list({ groupId: id }) : Promise.resolve([])), [id, isMember])
  const eventList = useAsync(() => (isMember ? events.upcoming(20, { groupId: id }) : Promise.resolve([])), [id, isMember])
  const [error, setError] = useState<unknown>(null)
  const [edit, setEdit] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', join_policy: 'open' as 'open' | 'approval' })
  const [inviting, setInviting] = useState(false)
  const [closing, setClosing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (g.loading) return <Spinner />
  if (!group) return <Empty>소모임을 찾지 못했어요.</Empty>
  const open = group.status === 'active'
  const closed = group.status === 'closed'
  const active = group.group_members?.filter((m) => m.active) ?? []
  const waiting = group.group_members?.filter((m) => !m.active) ?? []
  const name = (uid: string) => g.data?.people[uid]?.name ?? '동문'
  const invites = g.data?.invites ?? []
  const myInvite = invites.find((i) => i.member_id === me.id)
  const sentInvites = isLeader ? invites.filter((i) => i.member_id !== me.id) : []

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
            {open && (isLeader || isAdmin) && <Button variant="outline" size="sm" onClick={() => { setForm({ name: group.name, description: group.description ?? '', join_policy: group.join_policy }); setEdit(true) }}>관리</Button>}
            {open && !mine && !myInvite && <Button onClick={() => act(() => groups.join(id, me.id, group.join_policy))}>{group.join_policy === 'open' ? '가입하기' : '가입 신청'}</Button>}
            {closed && <Tag>닫음</Tag>}
            {mine && !mine.active && <Tag>승인 대기 중</Tag>}
            {mine && !isLeader && <Button variant="ghost" size="sm" onClick={() => { if (window.confirm('소모임에서 나갈까요?')) act(() => groups.leave(id, me.id)) }}>{mine.active ? '탈퇴' : '신청 취소'}</Button>}
          </div>
        </div>
      </Card>
      {closed && (
        <Card tone="sand" className="flex items-center gap-3 flex-wrap">
          <span className="flex-1 min-w-60">닫은 소모임이에요. 지난 글은 볼 수 있지만 새로 쓰거나 가입할 수 없어요.{!isAdmin && ' 다시 열려면 관리자에게 말해 주세요.'}</span>
          {isAdmin && <Button variant="outline" size="sm" onClick={() => { if (window.confirm('이 소모임을 다시 열까요?')) act(() => admin.setGroupStatus(id, 'active')) }}>다시 열기</Button>}
          {isAdmin && <Button variant="danger" size="sm" onClick={() => setDeleting(true)}>완전히 삭제</Button>}
        </Card>
      )}
      {myInvite && !mine?.active && (
        <Card tone="sand" className="flex items-center gap-3 flex-wrap">
          <span className="flex-1 font-bold">{myInvite.invited_by ? name(myInvite.invited_by) : '모임장'}님이 이 소모임에 초대했어요.</span>
          <Button size="sm" onClick={() => act(() => groups.respondInvite(id, true))}>수락하고 가입</Button>
          <Button variant="ghost" size="sm" onClick={() => act(() => groups.respondInvite(id, false))}>거절</Button>
        </Card>
      )}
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
              {closed ? null : mine?.active
                ? <Link to={`/posts/new?group=${id}`} className="no-underline self-end"><Button size="sm">글쓰기</Button></Link>
                : <p className="m-0 text-sm text-muted">관리자로 보고 있어요. 글을 쓰려면 소모임에 가입해 주세요.</p>}
              <PostList posts={postList.data ?? []} />
            </>
          )}
          {tab === 'events' && (
            <>
              {open && isLeader && <Link to={`/events/new?group=${id}`} className="no-underline self-end"><Button size="sm">일정 등록</Button></Link>}
              <EventList items={eventList.data ?? []} />
            </>
          )}
          {tab === 'members' && (
            <Card className="flex flex-col gap-3">
              {isAdmin && !group.leader_id && <p className="m-0 text-sm bg-sand rounded-[12px] px-4 py-3" role="status">모임장이 없어요. 멤버 가운데 새 모임장을 정해 주세요.</p>}
              {open && isLeader && (
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm text-muted">멤버 {active.length}명</span>
                  <Button size="sm" onClick={() => setInviting(true)}>멤버 초대</Button>
                </div>
              )}
              {sentInvites.length > 0 && (
                <div className="flex flex-col gap-2 pb-3 border-b border-line">
                  <div className="font-bold text-sm">초대 보냄 (수락 대기)</div>
                  {sentInvites.map((i) => (
                    <div key={i.member_id} className="flex items-center gap-3">
                      <Avatar name={name(i.member_id)} path={g.data?.people[i.member_id]?.photo_path} size={36} />
                      <span className="flex-1">{name(i.member_id)}</span>
                      <Button size="sm" variant="ghost" onClick={() => act(() => groups.cancelInvite(id, i.member_id))}>초대 취소</Button>
                    </div>
                  ))}
                </div>
              )}
              {isLeader && waiting.length > 0 && (
                <div className="flex flex-col gap-2 pb-3 border-b border-line">
                  <div className="font-bold text-sm">가입 신청</div>
                  {waiting.map((m) => (
                    <div key={m.member_id} className="flex items-center gap-3">
                      <Avatar name={name(m.member_id)} path={g.data?.people[m.member_id]?.photo_path} size={36} />
                      <span className="flex-1">{name(m.member_id)}</span>
                      <Button size="sm" variant="forest" onClick={() => act(() => groups.decide(id, m.member_id, true))}>승인</Button>
                      <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`${name(m.member_id)}님의 가입 신청을 거절할까요?`)) act(() => groups.decide(id, m.member_id, false)) }}>거절</Button>
                    </div>
                  ))}
                </div>
              )}
              {active.map((m) => (
                <div key={m.member_id} className="flex items-center gap-3">
                  <Avatar name={name(m.member_id)} path={g.data?.people[m.member_id]?.photo_path} size={36} />
                  <Link to={`/members/${m.member_id}`} className="flex-1">{name(m.member_id)}</Link>
                  {m.member_id === group.leader_id && <Tag tone="clay">모임장</Tag>}
                  {isAdmin && !isLeader && m.member_id !== group.leader_id && (
                    <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`${name(m.member_id)}님을 모임장으로 정할까요?`)) act(() => groups.update(id, { leader_id: m.member_id })) }}>모임장으로 정하기</Button>
                  )}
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

      {isLeader && (
        <InviteModal open={inviting} onClose={() => setInviting(false)}
          exclude={new Set([...active.map((m) => m.member_id), ...invites.map((i) => i.member_id)])}
          waiting={new Set(waiting.map((m) => m.member_id))}
          onInvite={(uid) => act(() => groups.invite(id, uid))} />
      )}

      <Modal open={edit} onClose={() => setEdit(false)} title="소모임 관리">
        {isLeader && <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); act(async () => { await groups.update(id, { ...form, name: form.name.trim() }); setEdit(false) }) }}>
          <Field label="이름"><Input required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="소개"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="가입 방식">
            <Select value={form.join_policy} onChange={(e) => setForm({ ...form, join_policy: e.target.value as 'open' | 'approval' })}>
              <option value="open">누구나 바로 가입</option>
              <option value="approval">모임장이 승인</option>
            </Select>
          </Field>
          <Button disabled={!form.name.trim()}>저장</Button>
        </form>}
        <div className={`flex items-center gap-3 ${isLeader ? 'mt-8 pt-5 border-t border-line' : ''}`}>
          <span className="flex-1 text-sm text-muted">더 이상 모이지 않으면 닫을 수 있어요. 지난 글은 멤버에게 남아요.</span>
          <Button variant="danger" size="sm" onClick={() => { setEdit(false); setClosing(true) }}>소모임 닫기</Button>
        </div>
      </Modal>
      {closing && <CloseGroupModal group={group} onClose={() => setClosing(false)} onDone={() => { setClosing(false); g.reload() }} />}
      {deleting && <DeleteGroupModal group={group} onClose={() => setDeleting(false)} onDone={() => nav('/groups', { replace: true })} />}
    </div>
  )
}

function InviteModal({ open, onClose, exclude, waiting, onInvite }: {
  open: boolean; onClose: () => void; exclude: Set<string>; waiting: Set<string>; onInvite: (uid: string) => Promise<void>
}) {
  const [q, setQ] = useState('')
  const list = useAsync<DirectoryEntry[]>(() => (open ? members.directory({ q: q.trim() || undefined }) : Promise.resolve([])), [open, q])
  const people = (list.data ?? []).filter((p) => !exclude.has(p.id))
  return (
    <Modal open={open} onClose={onClose} title="멤버 초대">
      <div className="flex flex-col gap-3">
        <Input placeholder="이름, 회사, 직함으로 찾기" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <p className="m-0 text-xs text-muted">초대받은 동문이 수락하면 승인 없이 바로 멤버가 돼요.</p>
        {list.loading ? <Spinner /> : people.length === 0 ? <Empty>초대할 동문이 없어요.</Empty> : (
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {people.slice(0, 50).map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Avatar name={p.name} path={p.photo_path} size={36} />
                <span className="flex-1">{p.name} <span className="text-xs text-muted">{p.cohort}기</span></span>
                <Button size="sm" variant={waiting.has(p.id) ? 'forest' : 'outline'} onClick={() => onInvite(p.id)}>
                  {waiting.has(p.id) ? '신청 승인' : '초대'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
