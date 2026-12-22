import { useState } from 'react'
import { Link } from 'react-router-dom'
import { groups, members } from '../lib/api'
import { useMe } from '../lib/session'
import type { Group } from '../lib/types'
import { CohortRooms } from '../components/CohortRooms'
import { Button, Card, Empty, ErrorText, Field, Input, Modal, PageTitle, Select, Spinner, Tag, Textarea, useAsync } from '../components/ui'

export function Groups() {
  const me = useMe()
  const list = useAsync(async () => {
    const [gs, invites] = await Promise.all([groups.list(), groups.myInvites(me.id)])
    const leaders = await members.byIds(gs.map((g) => g.leader_id))
    return { gs, leaders, invites }
  }, [])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [policy, setPolicy] = useState<Group['join_policy']>('open')
  const [error, setError] = useState<unknown>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const active = list.data?.gs.filter((g) => g.status === 'active') ?? []
  const closed = list.data?.gs.filter((g) => g.status === 'closed' && (g.leader_id === me.id || g.group_members?.some((m) => m.member_id === me.id && m.active))) ?? []
  const mineWaiting = list.data?.gs.filter((g) => g.status === 'pending' && g.created_by === me.id) ?? []

  return (
    <div className="max-w-4xl mx-auto">
      <PageTitle sub="관심사가 같은 동문끼리 모여요" action={<Button onClick={() => { setOpen(true); setDone(false) }}>소모임 개설 신청</Button>}>소모임</PageTitle>
      <CohortRooms className="mb-4" />
      {(list.data?.invites.length ?? 0) > 0 && (
        <Card tone="sand" className="mb-4 flex flex-col gap-1.5">
          <div className="font-bold">받은 초대</div>
          {list.data?.invites.map((i) => (
            <Link key={i.group_id} to={`/groups/${i.group_id}`} className="text-sm">{i.groups?.name ?? '소모임'} 소모임에서 초대했어요 →</Link>
          ))}
        </Card>
      )}
      {mineWaiting.length > 0 && <Card tone="sand" className="mb-4 text-sm">개설 승인을 기다리는 소모임: {mineWaiting.map((g) => g.name).join(', ')}</Card>}
      {list.loading ? <Spinner /> : active.length === 0 ? <Empty>아직 소모임이 없어요. 첫 소모임을 열어 보세요.</Empty> : (
        <div className="grid md:grid-cols-2 gap-4">
          {active.map((g) => {
            const count = g.group_members?.filter((m) => m.active).length ?? 0
            const mine = g.group_members?.find((m) => m.member_id === me.id)
            return (
              <Link key={g.id} to={`/groups/${g.id}`} className="no-underline text-ink">
                <Card className="h-full flex flex-col gap-2 transition">
                  <div className="flex items-center gap-2">
                    <h2 className="m-0 font-display text-xl flex-1">{g.name}</h2>
                    {mine?.active && <Tag tone="forest">가입함</Tag>}
                    {mine && !mine.active && <Tag>승인 대기</Tag>}
                  </div>
                  <p className="m-0 text-sm text-ink-soft line-clamp-2">{g.description}</p>
                  <div className="text-xs text-muted mt-auto">모임장 {g.leader_id ? list.data?.leaders[g.leader_id]?.name ?? '-' : '-'} · {count}명 · {g.join_policy === 'open' ? '바로 가입' : '모임장 승인'}</div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
      {closed.length > 0 && (
        <Card tone="sand" className="mt-4 flex flex-col gap-1.5">
          <div className="font-bold">닫은 소모임</div>
          {closed.map((g) => <Link key={g.id} to={`/groups/${g.id}`} className="text-sm">{g.name} 지난 글 보기 →</Link>)}
        </Card>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="소모임 개설 신청">
        {done ? <p className="text-forest">신청했어요. 관리자가 승인하면 목록에 보여요.</p> : (
          <form className="flex flex-col gap-3" onSubmit={async (e) => {
            e.preventDefault(); setBusy(true); setError(null)
            try { await groups.create({ name: name.trim(), description: desc, join_policy: policy, uid: me.id }); setDone(true); setName(''); setDesc(''); list.reload() } catch (err) { setError(err) } finally { setBusy(false) }
          }}>
            <Field label="이름"><Input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="소개"><Textarea value={desc} maxLength={1000} onChange={(e) => setDesc(e.target.value)} /></Field>
            <Field label="가입 방식">
              <Select value={policy} onChange={(e) => setPolicy(e.target.value as Group['join_policy'])}>
                <option value="open">누구나 바로 가입</option>
                <option value="approval">모임장이 승인</option>
              </Select>
            </Field>
            <ErrorText error={error} />
            <Button disabled={busy || !name.trim()}>신청하기</Button>
          </form>
        )}
      </Modal>
    </div>
  )
}
