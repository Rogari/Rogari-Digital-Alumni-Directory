import { useState } from 'react'
import { faculty, storage } from '../lib/api'
import { useMe } from '../lib/session'
import { newFileName, resizeProfile } from '../lib/image'
import { FIELD_OPTIONS, type Faculty, type FacultyInput } from '../lib/types'
import { Avatar, Button, Card, Chip, Empty, ErrorText, Field, Input, Modal, Spinner, Textarea, useAsync } from '../components/ui'

const EMPTY: FacultyInput = { name: '', position: '교수', lab: null, fields: [], bio: null, email: null, homepage: null, photo_path: null, sort_order: 100 }

/** 관리자: 교수진 프로필 등록·수정·삭제. 교수님은 로그인하지 않아요. */
export function AdminFaculty() {
  const list = useAsync(() => faculty.list(), [])
  const [editing, setEditing] = useState<Faculty | 'new' | null>(null)
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-wrap items-center gap-3">
        <p className="m-0 flex-1 text-sm text-muted min-w-[240px]">교수님은 로그인하지 않고, 여기서 올린 프로필이 명부의 <b>교수진</b> 탭에 보여요. 승인된 동문만 볼 수 있어요.</p>
        <Button onClick={() => setEditing('new')}>교수진 추가</Button>
      </Card>
      <ErrorText error={list.error} />
      {list.loading ? <Spinner /> : !list.data?.length ? <Empty>아직 등록된 교수진이 없어요.</Empty> : (
        <div className="flex flex-col gap-2">
          {list.data.map((f) => (
            <Card key={f.id} className="flex items-center gap-3 py-3">
              <Avatar name={f.name} path={f.photo_path} size={44} />
              <div className="flex-1 min-w-0">
                <div className="font-bold">{f.name} <span className="text-sm text-muted font-normal">{f.position}</span></div>
                <div className="text-sm text-muted truncate">{[f.lab, f.fields.join(', ')].filter(Boolean).join(' · ') || '-'}</div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setEditing(f)}>수정</Button>
            </Card>
          ))}
        </div>
      )}
      {editing && (
        <FacultyForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />
      )}
    </div>
  )
}

function FacultyForm({ initial, onClose, onSaved }: { initial: Faculty | null; onClose: () => void; onSaved: () => void }) {
  const me = useMe()
  const [f, setF] = useState<FacultyInput>(() => initial ? {
    name: initial.name, position: initial.position, lab: initial.lab, fields: initial.fields, bio: initial.bio,
    email: initial.email, homepage: initial.homepage, photo_path: initial.photo_path, sort_order: initial.sort_order,
  } : EMPTY)
  const [extraField, setExtraField] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [uploaded, setUploaded] = useState<string[]>([])   // 이번에 올렸지만 저장하지 않은 사진은 닫을 때 지워요
  const set = <K extends keyof FacultyInput>(k: K, v: FacultyInput[K]) => setF((x) => ({ ...x, [k]: v }))
  const txt = (v: string) => (v.trim() ? v : null)

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const toggleField = (x: string) => set('fields', f.fields.includes(x) ? f.fields.filter((y) => y !== x) : [...f.fields, x])

  async function onPhoto(file: File | undefined) {
    if (!file) return
    await run(async () => {
      const blob = await resizeProfile(file)
      const path = await storage.upload(`faculty/${me.id}/${newFileName()}`, blob)
      setUploaded((u) => [...u, path])
      set('photo_path', path)
    })
  }

  async function save() {
    await run(async () => {
      const homepage = f.homepage?.trim() ? (/^https?:\/\//i.test(f.homepage.trim()) ? f.homepage.trim() : `https://${f.homepage.trim()}`) : null
      const row = { ...f, name: f.name.trim(), homepage, email: f.email?.trim().toLowerCase() || null }
      if (initial) {
        await faculty.update(initial.id, row)
        if (initial.photo_path && initial.photo_path !== row.photo_path) await storage.remove([initial.photo_path]).catch(() => {})
      } else {
        await faculty.create(row)
      }
      await storage.remove(uploaded.filter((p) => p !== row.photo_path)).catch(() => {})
      onSaved()
    })
  }

  async function remove() {
    if (!initial) return
    await run(async () => {
      await faculty.remove(initial.id)
      await storage.remove([...new Set([initial.photo_path, ...uploaded].filter((p): p is string => !!p))]).catch(() => {})
      onSaved()
    })
  }

  const cancel = () => { storage.remove(uploaded).catch(() => {}); onClose() }

  return (
    <Modal open onClose={cancel} title={initial ? '교수진 수정' : '교수진 추가'}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save() }}>
        <div className="flex items-center gap-4">
          <Avatar name={f.name || '교수'} path={f.photo_path} size={72} />
          <label className="cursor-pointer text-clay-dark text-sm">
            <input type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
            {f.photo_path ? '사진 바꾸기' : '사진 올리기'}
          </label>
          {f.photo_path && <button type="button" className="text-sm text-muted cursor-pointer" onClick={() => set('photo_path', null)}>사진 빼기</button>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="이름 (필수)"><Input required maxLength={40} value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <Field label="직위"><Input value={f.position ?? ''} placeholder="교수, 부교수, 겸임교수" onChange={(e) => set('position', txt(e.target.value))} /></Field>
        </div>
        <Field label="연구실"><Input value={f.lab ?? ''} placeholder="자연어처리 연구실" onChange={(e) => set('lab', txt(e.target.value))} /></Field>
        <div>
          <div className="text-sm text-ink-soft mb-1.5">연구 분야</div>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set([...FIELD_OPTIONS, ...f.fields])].map((x) => <Chip key={x} active={f.fields.includes(x)} onClick={() => toggleField(x)}>{x}</Chip>)}
          </div>
          <div className="flex gap-2 mt-2">
            <Input aria-label="다른 분야" placeholder="목록에 없는 분야" value={extraField} onChange={(e) => setExtraField(e.target.value)} />
            <Button type="button" variant="outline" size="sm" className="shrink-0 whitespace-nowrap" disabled={!extraField.trim()} onClick={() => { if (!f.fields.includes(extraField.trim())) set('fields', [...f.fields, extraField.trim()]); setExtraField('') }}>분야 추가</Button>
          </div>
        </div>
        <Field label="소개"><Textarea maxLength={2000} value={f.bio ?? ''} onChange={(e) => set('bio', txt(e.target.value))} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="이메일"><Input type="email" value={f.email ?? ''} onChange={(e) => set('email', txt(e.target.value))} /></Field>
          <Field label="홈페이지"><Input value={f.homepage ?? ''} placeholder="https://" onChange={(e) => set('homepage', txt(e.target.value))} /></Field>
        </div>
        <Field label="보이는 순서" hint="숫자가 작을수록 앞에 보여요. 같으면 이름순이에요.">
          <Input type="number" className="w-28" value={f.sort_order} onChange={(e) => set('sort_order', Number(e.target.value) || 0)} />
        </Field>
        <p className="m-0 text-xs text-muted">여기 넣은 이메일과 홈페이지는 승인된 동문 모두에게 보여요. 교수님께 공개해도 되는지 먼저 확인해 주세요.</p>
        <ErrorText error={error} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="dark" disabled={busy || !f.name.trim()}>{initial ? '저장' : '추가'}</Button>
          <Button type="button" variant="ghost" onClick={cancel}>취소</Button>
          <span className="flex-1" />
          {initial && (confirmDelete
            ? <Button type="button" variant="danger" size="sm" disabled={busy} onClick={remove}>정말 삭제</Button>
            : <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDelete(true)}>삭제</Button>)}
        </div>
      </form>
    </Modal>
  )
}
