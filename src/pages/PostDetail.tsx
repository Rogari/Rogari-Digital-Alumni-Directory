import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { admin, groups, members, posts, storage } from '../lib/api'
import { useMe } from '../lib/session'
import { fmtAgo } from '../lib/format'
import { BOARD_LABEL, type DirectoryEntry } from '../lib/types'
import { RichText } from '../components/RichText'
import { Avatar, Button, Card, Empty, ErrorText, Modal, Select, Spinner, Tag, Textarea, useAsync } from '../components/ui'

const REPORT_CATEGORIES = ['명예훼손·모욕', '개인정보 노출', '초상권(사진)', '저작권 침해', '음란·불법 정보', '광고·스팸', '기타']

export function PostDetail() {
  const id = Number(useParams().id)
  const me = useMe()
  const nav = useNavigate()
  const post = useAsync(() => posts.get(id), [id])
  const comments = useAsync(() => posts.comments(id), [id])
  const group = useAsync(() => (post.data?.group_id ? groups.get(post.data.group_id) : Promise.resolve(null)), [post.data?.group_id])
  const [authors, setAuthors] = useState<Record<string, DirectoryEntry>>({})
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [viewer, setViewer] = useState<string | null>(null)
  const [body, setBody] = useState('')
  const [report, setReport] = useState<{ type: 'post' | 'comment'; id: number } | null>(null)
  const [reason, setReason] = useState('')
  const [category, setCategory] = useState(REPORT_CATEGORIES[0])
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const ids = [post.data?.author_id ?? null, ...(comments.data ?? []).map((c) => c.author_id)]
    members.byIds(ids).then(setAuthors).catch(() => {})
  }, [post.data, comments.data])
  useEffect(() => {
    const ph = post.data?.post_photos ?? []
    storage.urls(ph.flatMap((p) => [p.thumb_path])).then(setPhotos).catch(() => {})
  }, [post.data])

  if (post.loading) return <Spinner />
  const p = post.data
  if (!p) return <Empty>글을 찾지 못했어요.</Empty>
  const author = p.author_id ? authors[p.author_id] : undefined
  const home = p.group_id ? `/groups/${p.group_id}` : p.cohort ? `/cohorts/${p.cohort}` : '/board'
  const isLeader = group.data?.leader_id === me.id
  const canEdit = p.author_id === me.id
  const canDelete = canEdit || me.role === 'admin' || isLeader
  const sorted = [...(p.post_photos ?? [])].sort((a, b) => a.sort - b.sort)

  async function openFull(path: string) {
    const m = await storage.urls([path])
    setViewer(m[path] ?? null)
  }

  async function act(fn: () => Promise<void>) {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-4">
      <Link to={home}>← {p.group_id ? group.data?.name ?? '소모임' : p.cohort ? `${p.cohort}기 방으` : '이야기'}로</Link>
      <Card className="p-6 md:p-8">
        <div className="flex gap-1.5 mb-2">{p.cohort && <Tag>{p.cohort}기 방</Tag>}{p.pinned && <Tag tone="coral">고정</Tag>}<Tag tone={p.board === 'notice' || p.board === 'family' ? 'coral' : 'sand'}>{BOARD_LABEL[p.board]}</Tag>{p.hidden && <Tag>신고로 숨김</Tag>}</div>
        <h1 className="m-0 font-display text-[26px] leading-snug">{p.title}</h1>
        <div className="flex items-center gap-2.5 mt-3 text-sm text-muted">
          <Avatar name={author?.name ?? '?'} path={author?.photo_path} size={32} />
          {author ? <Link to={`/members/${author.id}`}>{author.name}</Link> : '탈퇴한 동문'}
          <span>· {author?.cohort ? `${author.cohort}기 · ` : ''}{fmtAgo(p.created_at)}</span>
        </div>
        <p className="mt-5 whitespace-pre-wrap leading-relaxed text-[16px]"><RichText text={p.body} /></p>
        {sorted.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-4">
            {sorted.map((ph) => photos[ph.thumb_path] && (
              <button key={ph.id} onClick={() => openFull(ph.path)} className="cursor-pointer p-0 border-0 bg-transparent" aria-label="사진 크게 보기">
                <img src={photos[ph.thumb_path]} alt="" className="w-full aspect-square object-cover rounded-[12px]" />
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2 mt-6">
          {canEdit && <Link to={`/posts/${p.id}/edit`} className="no-underline"><Button variant="outline" size="sm">수정</Button></Link>}
          {canDelete && <Button variant="outline" size="sm" onClick={() => act(async () => { if (confirmDelete()) { await posts.remove(p); nav(home, { replace: true }) } })}>삭제</Button>}
          {p.hidden && me.role === 'admin' && <Button variant="outline" size="sm" onClick={() => act(async () => { await admin.unhide('post', p.id); post.reload() })}>다시 보이기</Button>}
          {!canEdit && <Button variant="ghost" size="sm" onClick={() => setReport({ type: 'post', id: p.id })}>신고</Button>}
        </div>
        <ErrorText error={error} />
      </Card>

      <Card>
        <h2 className="m-0 text-base font-bold mb-3">댓글 {comments.data?.length ?? 0}</h2>
        <ul className="m-0 p-0 list-none flex flex-col gap-3">
          {comments.data?.map((c) => {
            const a = c.author_id ? authors[c.author_id] : undefined
            return (
              <li key={c.id} className="flex gap-3">
                <Avatar name={a?.name ?? '?'} path={a?.photo_path} size={36} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm"><b>{a?.name ?? '탈퇴한 동문'}</b> <span className="text-muted text-xs">{fmtAgo(c.created_at)}</span>{c.hidden && <span className="text-xs text-muted"> · 숨김</span>}</div>
                  <p className="m-0 whitespace-pre-wrap text-[15px]">{c.body}</p>
                  <div className="flex gap-3 text-xs mt-1">
                    {(c.author_id === me.id || me.role === 'admin') && <button className="cursor-pointer text-muted" onClick={() => act(async () => { await posts.removeComment(c.id); comments.reload() })}>삭제</button>}
                    {c.hidden && me.role === 'admin' && <button className="cursor-pointer text-clay-dark" onClick={() => act(async () => { await admin.unhide('comment', c.id); comments.reload() })}>다시 보이기</button>}
                    {c.author_id !== me.id && <button className="cursor-pointer text-muted" onClick={() => setReport({ type: 'comment', id: c.id })}>신고</button>}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
        {group.data?.status === 'closed' ? <p className="mt-4 mb-0 text-sm text-muted">닫은 소모임이라 새 댓글을 쓸 수 없어요.</p> : <form className="flex flex-col gap-2 mt-4" onSubmit={(e) => { e.preventDefault(); act(async () => { await posts.addComment(p.id, body.trim(), me.id); setBody(''); comments.reload() }) }}>
          <Textarea aria-label="댓글" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} placeholder="따뜻한 한마디를 남겨 주세요" className="min-h-20" />
          <Button className="self-end" disabled={busy || !body.trim()}>댓글 달기</Button>
        </form>}
      </Card>

      <Modal open={!!report} onClose={() => { setReport(null); setDone(null) }} title="신고하기">
        {done ? <p className="text-forest">{done}</p> : (
          <form className="flex flex-col gap-3" onSubmit={(e) => {
            e.preventDefault()
            act(async () => { await posts.report(report!.type, report!.id, `[${category}] ${reason.trim()}`.slice(0, 500), me.id); setReason(''); setDone('신고가 접수됐어요. 관리자가 확인할게요.') })
          }}>
            <Select aria-label="신고 종류" value={category} onChange={(e) => setCategory(e.target.value)}>
              {REPORT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
            <Textarea required value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="어떤 점이 문제인지 알려 주세요" aria-label="신고 사유" />
            <p className="m-0 text-xs text-muted">명예훼손이나 사생활 침해를 당한 본인이라면 그 사실을 적어 주세요. 운영진이 확인해 가리거나(최대 30일 임시 조치) 지우고, 결과를 알려 드려요.</p>
            <Button disabled={busy || !reason.trim()}>신고 보내기</Button>
          </form>
        )}
      </Modal>

      {viewer && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4" onClick={() => setViewer(null)}>
          <img src={viewer} alt="" className="max-w-full max-h-full rounded-[6px]" />
          <button aria-label="닫기" className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/20 text-white text-2xl cursor-pointer">×</button>
        </div>
      )}
    </div>
  )
}

function confirmDelete() {
  return window.confirm('이 글을 삭제할까요? 되돌릴 수 없어요.')
}
