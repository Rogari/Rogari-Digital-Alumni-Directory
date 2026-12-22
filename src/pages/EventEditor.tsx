import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { events, groups, members } from '../lib/api'
import { useMe } from '../lib/session'
import { fromLocalInput, toLocalInput } from '../lib/format'
import { RichEditor } from '../components/RichEditor'
import { Button, Card, ErrorText, Field, Input, PageTitle, Select, useAsync } from '../components/ui'

export function EventEditor() {
  const me = useMe()
  const nav = useNavigate()
  const { id: idParam } = useParams()
  const editId = idParam ? Number(idParam) : null
  const [params] = useSearchParams()
  const [groupId, setGroupId] = useState<number | null>(params.get('group') ? Number(params.get('group')) : null)
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [audience, setAudience] = useState<'all' | 'cohort'>(me.role === 'admin' && !params.get('cohort') ? 'all' : 'cohort')
  // 고칠 때는 일정의 원래 기수를 지켜요(관리자가 다른 기수 일정을 고쳐도 바뀌지 않게).
  const [cohort, setCohort] = useState<number | null>(params.get('cohort') ? Number(params.get('cohort')) : me.cohort)
  // 석사와 박사 기수가 다르면 두 기수 가운데 고를 수 있어요.
  const mine = useAsync(() => members.myCohorts(me.id), [me.id])
  const cohorts = [...new Set([...(mine.data ?? []), ...(cohort ? [cohort] : [])])].sort((a, b) => a - b)
  const [groupName, setGroupName] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (editId) events.get(editId).then((e) => {
      if (!e) return
      setTitle(e.title); setStart(toLocalInput(e.starts_at)); setEnd(toLocalInput(e.ends_at)); setLocation(e.location ?? '')
      setDescription(e.description ?? ''); setAudience(e.cohort ? 'cohort' : 'all'); setCohort(e.cohort ?? me.cohort); setGroupId(e.group_id)
    }).catch(setError)
  }, [editId, me.cohort])
  useEffect(() => { if (groupId) groups.get(groupId).then((g) => setGroupName(g?.name ?? null)) }, [groupId])

  async function submit() {
    if (end && end < start) { setError('끝나는 시간이 시작보다 빨라요. 시간을 다시 확인해 주세요'); return }
    setBusy(true); setError(null)
    try {
      const row = {
        title: title.trim(), starts_at: fromLocalInput(start)!, ends_at: fromLocalInput(end), location: location || null,
        description: description || null, group_id: groupId, cohort: !groupId && audience === 'cohort' ? cohort : null, created_by: me.id,
      }
      let id = editId
      if (id) { const { created_by: _c, ...upd } = row; void _c; await events.update(id, upd) }
      else id = await events.create(row)
      nav(`/events/${id}`, { replace: true })
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <PageTitle sub={groupName ? `${groupName} 소모임 일정` : undefined}>{editId ? '일정 수정' : '일정 등록'}</PageTitle>
      <Card className="flex flex-col gap-4">
        <Field label="제목"><Input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="grid md:grid-cols-2 gap-4">
          <Field label="시작 (한국 시간)"><Input type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="끝 (선택)"><Input type="datetime-local" min={start} value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <Field label="장소"><Input value={location} onChange={(e) => setLocation(e.target.value)} /></Field>
        {!groupId && (
          <Field label="대상" hint={me.role !== 'admin' ? '전체 대상 일정은 관리자만 등록할 수 있어요.' : undefined}>
            <Select value={audience === 'all' ? 'all' : cohort ?? ''} onChange={(e) => {
              if (e.target.value === 'all') setAudience('all')
              else { setAudience('cohort'); setCohort(Number(e.target.value)) }
            }}>
              {me.role === 'admin' && <option value="all">전체 동문</option>}
              {cohorts.map((c) => <option key={c} value={c}>{mine.data?.includes(c) ? `우리 기수(${c}기)` : `${c}기`}</option>)}
            </Select>
          </Field>
        )}
        <RichEditor label="설명" value={description} onChange={setDescription} />
        <ErrorText error={error} />
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => nav(-1)}>취소</Button>
          <Button className="flex-1" disabled={busy || !title.trim() || !start} onClick={submit}>저장</Button>
        </div>
      </Card>
    </div>
  )
}
