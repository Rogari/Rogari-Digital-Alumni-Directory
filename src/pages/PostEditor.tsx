import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { groups, posts, storage } from '../lib/api'
import { newFileName, resizePostPhoto } from '../lib/image'
import { useMe } from '../lib/session'
import { BOARD_LABEL, type Board, type Post } from '../lib/types'
import { PhotoPicker } from '../components/PhotoPicker'
import { RichEditor } from '../components/RichEditor'
import { Button, Card, ErrorText, Field, Input, PageTitle, Select } from '../components/ui'

const MAX_PHOTOS = 10
const MAX_BODY = 20000 // DB 제한과 같아요. 서식 표시도 글자 수에 들어가요.

export function PostEditor() {
  const me = useMe()
  const nav = useNavigate()
  const { id: idParam } = useParams()
  const editId = idParam ? Number(idParam) : null
  const [params] = useSearchParams()
  const groupId = params.get('group') ? Number(params.get('group')) : null
  const cohortParam = params.get('cohort') ? Number(params.get('cohort')) : null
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
  // 글은 저장됐는데 사진에서 실패했을 때, 다시 눌러도 같은 글이 또 생기지 않게 기억해요.
  const savedId = useRef<number | null>(null)
  const [photosSaved, setPhotosSaved] = useState(0)
  // 고칠 때 뺀 사진. 저장을 눌러야 실제로 지워요.
  const [removed, setRemoved] = useState<number[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})

  useEffect(() => {
    if (editId) posts.get(editId).then((p) => {
      if (!p) return
      setExisting(p); setBoard(p.board); setTitle(p.title); setBody(p.body); setPinned(p.pinned)
    }).catch(setError)
  }, [editId])
  useEffect(() => {
    storage.urls((existing?.post_photos ?? []).map((ph) => ph.thumb_path)).then(setThumbs).catch(() => {})
  }, [existing])
  const gid = existing?.group_id ?? groupId
  const room = existing ? existing.cohort : gid ? null : cohortParam
  useEffect(() => {
    if (gid) groups.get(gid).then((g) => setIsLeader(g?.leader_id === me.id)).catch(() => {})
  }, [gid, me.id])

  const canNotice = me.role === 'admin' || (!!gid && isLeader)
  const canPin = me.role === 'admin' || (!!gid && isLeader)
  const before = [...(existing?.post_photos ?? [])].sort((a, b) => a.sort - b.sort)
  const kept = before.filter((ph) => !removed.includes(ph.id))
  const nextSort = (before.at(-1)?.sort ?? -1) + 1

  async function submit() {
    setBusy(true); setError(null)
    try {
      // 못 여는 사진이 있으면 글을 저장하기 전에 알려 줘요.
      const ready: { full: Blob; thumb: Blob }[] = []
      for (const [i, f] of files.entries()) {
        setProgress(`사진 ${i + 1}/${files.length} 줄이는 중…`)
        ready.push(await resizePostPhoto(f))
      }
      setProgress('')
      let id = editId ?? savedId.current
      if (id) await posts.update(id, { board, title: title.trim(), body, pinned })
      else id = await posts.create({ board, title: title.trim(), body, pinned, group_id: gid, cohort: room, author_id: me.id })
      savedId.current = id
      await posts.removePhotos(before.filter((ph) => removed.includes(ph.id)))
      for (const [i, { full, thumb }] of ready.entries()) {
        setProgress(`사진 ${i + 1}/${ready.length} 올리는 중…`)
        const name = newFileName()
        const photo = { path: `posts/${me.id}/${name}`, thumb_path: `posts/${me.id}/t-${name}` }
        try {
          await storage.upload(photo.path, full)
          await storage.upload(photo.thumb_path, thumb)
          await posts.addPhotos(id, [photo], nextSort + photosSaved + i)
        } catch (e) {
          await storage.remove([photo.path, photo.thumb_path]).catch(() => {})
          setPhotosSaved(photosSaved + i)
          setFiles(files.slice(i))   // 이미 올린 사진은 빼고, 남은 사진만 다시 올려요
          throw new Error(`글은 저장됐지만 사진 ${ready.length - i}장을 못 올렸어요. 다시 누르면 남은 사진만 올려요. (${e instanceof Error ? e.message : e})`)
        }
      }
      nav(`/posts/${id}`, { replace: true })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false); setProgress('')
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <PageTitle>{editId ? '글 수정' : gid ? '소모임에 글쓰기' : room ? `${room}기 방에 글쓰기` : '글쓰기'}</PageTitle>
      <Card className="flex flex-col gap-4">
        <Field label="게시판">
          <Select value={board} onChange={(e) => setBoard(e.target.value as Board)}>
            {(Object.keys(BOARD_LABEL) as Board[]).filter((b) => b !== 'notice' || canNotice).map((b) => <option key={b} value={b}>{BOARD_LABEL[b]}</option>)}
          </Select>
        </Field>
        <Field label="제목"><Input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <RichEditor label="내용" className="min-h-48" value={body} onChange={setBody} />
        {body.length > MAX_BODY && <p role="alert" className="m-0 text-sm text-red-700">내용이 너무 길어요. {(body.length - MAX_BODY).toLocaleString()}자를 줄여 주세요.</p>}
        <div>
          <span className="text-sm text-ink-soft">사진 (최대 {MAX_PHOTOS}장, 자동으로 줄여요)</span>
          {before.length > 0 && <p className="text-xs text-muted mt-1">이미 붙은 사진 {kept.length}장{removed.length > 0 ? `, 저장하면 ${removed.length}장이 지워져요` : ''}</p>}
          {kept.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {kept.map((ph) => (
                <div key={ph.id} className="relative w-20 h-20 rounded-[12px] bg-sand">
                  {thumbs[ph.thumb_path] && <img src={thumbs[ph.thumb_path]} alt="" className="w-20 h-20 rounded-[12px] object-cover" />}
                  <button type="button" aria-label="이미 붙은 사진 빼기" disabled={busy} onClick={() => setRemoved([...removed, ph.id])}
                    className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-ink text-cream text-sm cursor-pointer">×</button>
                </div>
              ))}
            </div>
          )}
          <div className="mt-2"><PhotoPicker files={files} onChange={setFiles} max={MAX_PHOTOS - kept.length - photosSaved} /></div>
        </div>
        <p className="m-0 text-xs text-muted leading-relaxed bg-sand rounded-[12px] px-3 py-2">
          올리기 전에 확인해 주세요. 사진에 얼굴이 나온 동문에게는 올려도 되는지 먼저 물어봐 주세요. 다른 사람이 만든 글, 사진, 자료는 허락받은 것만 올려 주세요.
          다른 사람의 연락처 같은 개인정보나 명예를 해치는 내용은 신고되면 가려질 수 있고, 책임은 올린 사람에게 있어요. <a href="#/terms" target="_blank" rel="noopener">이용약관</a>
        </p>
        {canPin && <label className="flex items-center gap-2.5 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-forest" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> 맨 위에 고정</label>}
        <ErrorText error={error} />
        {progress && <p className="text-sm text-muted" role="status">{progress}</p>}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => nav(-1)}>취소</Button>
          <Button className="flex-1" disabled={busy || !title.trim() || body.length > MAX_BODY} onClick={submit}>{editId ? '저장' : '올리기'}</Button>
        </div>
      </Card>
    </div>
  )
}
