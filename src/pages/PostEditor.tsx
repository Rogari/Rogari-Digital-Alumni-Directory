import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { groups, posts, storage } from '../lib/api'
import { newFileName, resizePostPhoto } from '../lib/image'
import { useMe } from '../lib/session'
import { BOARD_LABEL, type Board, type Post } from '../lib/types'
import { PhotoPicker } from '../components/PhotoPicker'
import { Button, Card, ErrorText, Field, Input, PageTitle, Select, Textarea } from '../components/ui'

const MAX_PHOTOS = 10

export function PostEditor() {
  const me = useMe()
  const nav = useNavigate()
  const { id: idParam } = useParams()
  const editId = idParam ? Number(idParam) : null
  const [params] = useSearchParams()
  const groupId = params.get('group') ? Number(params.get('group')) : null
  const [existing, setExisting] = useState<Post | null>(null)
  const [board, setBoard] = useState<Board>((params.get('b') as Board) || (groupId ? 'free' : 'free'))
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [pinned, setPinned] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [isLeader, setIsLeader] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    if (editId) posts.get(editId).then((p) => {
      if (!p) return
      setExisting(p); setBoard(p.board); setTitle(p.title); setBody(p.body); setPinned(p.pinned)
    }).catch(setError)
  }, [editId])
  const gid = existing?.group_id ?? groupId
  useEffect(() => {
    if (gid) groups.get(gid).then((g) => setIsLeader(g?.leader_id === me.id)).catch(() => {})
  }, [gid, me.id])

  const canNotice = me.role === 'admin' || (!!gid && isLeader)
  const canPin = me.role === 'admin' || (!!gid && isLeader)
  const existingCount = existing?.post_photos?.length ?? 0

  async function submit() {
    setBusy(true); setError(null)
    try {
      let id = editId
      if (id) await posts.update(id, { board, title: title.trim(), body, pinned })
      else id = await posts.create({ board, title: title.trim(), body, pinned, group_id: gid, author_id: me.id })
      const uploaded: { path: string; thumb_path: string }[] = []
      for (const [i, f] of files.entries()) {
        setProgress(`사진 ${i + 1}/${files.length} 줄여서 올리는 중…`)
        const { full, thumb } = await resizePostPhoto(f)
        const name = newFileName()
        uploaded.push({
          path: await storage.upload(`posts/${me.id}/${name}`, full),
          thumb_path: await storage.upload(`posts/${me.id}/t-${name}`, thumb),
        })
      }
      await posts.addPhotos(id!, uploaded, existingCount)
      nav(`/posts/${id}`, { replace: true })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false); setProgress('')
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <PageTitle>{editId ? '글 수정' : gid ? '소모임에 글쓰기' : '글쓰기'}</PageTitle>
      <Card className="flex flex-col gap-4">
        <Field label="게시판">
          <Select value={board} onChange={(e) => setBoard(e.target.value as Board)}>
            {(Object.keys(BOARD_LABEL) as Board[]).filter((b) => b !== 'notice' || canNotice).map((b) => <option key={b} value={b}>{BOARD_LABEL[b]}</option>)}
          </Select>
        </Field>
        <Field label="제목"><Input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="내용"><Textarea className="min-h-48" maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <div>
          <span className="text-sm text-ink-soft">사진 (최대 {MAX_PHOTOS}장, 자동으로 줄여요)</span>
          {existingCount > 0 && <p className="text-xs text-muted mt-1">이미 붙은 사진 {existingCount}장</p>}
          <div className="mt-2"><PhotoPicker files={files} onChange={setFiles} max={MAX_PHOTOS - existingCount} /></div>
        </div>
        {canPin && <label className="flex items-center gap-2.5 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-forest" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> 맨 위에 고정</label>}
        <ErrorText error={error} />
        {progress && <p className="text-sm text-muted" role="status">{progress}</p>}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => nav(-1)}>취소</Button>
          <Button variant="dark" className="flex-1" disabled={busy || !title.trim()} onClick={submit}>{editId ? '저장' : '올리기'}</Button>
        </div>
      </Card>
    </div>
  )
}
