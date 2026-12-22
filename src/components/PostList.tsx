import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { members, storage } from '../lib/api'
import { fmtAgo } from '../lib/format'
import { plainText } from '../lib/richtext'
import { BOARD_LABEL, type DirectoryEntry, type Post } from '../lib/types'
import { Empty, Tag } from './ui'

export function PostList({ posts, showBoard = true }: { posts: Post[]; showBoard?: boolean }) {
  const [authors, setAuthors] = useState<Record<string, DirectoryEntry>>({})
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  useEffect(() => {
    members.byIds(posts.map((p) => p.author_id)).then(setAuthors).catch(() => {})
    storage.urls(posts.map((p) => p.post_photos?.sort((a, b) => a.sort - b.sort)[0]?.thumb_path)).then(setThumbs).catch(() => {})
  }, [posts])
  if (!posts.length) return <Empty>아직 글이 없어요.</Empty>
  return (
    <div className="flex flex-col gap-3">
      {posts.map((p) => {
        const thumb = p.post_photos?.[0]?.thumb_path
        return (
          <Link key={p.id} to={`/posts/${p.id}`} className="no-underline text-ink">
            <article className="bg-paper rounded-[16px] p-4 md:p-5 flex gap-4 transition">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-1.5">
                  {p.pinned && <Tag tone="coral">고정</Tag>}
                  {showBoard && <Tag tone={p.board === 'notice' || p.board === 'family' ? 'coral' : 'sand'}>{BOARD_LABEL[p.board]}</Tag>}
                  {p.hidden && <Tag>숨김</Tag>}
                </div>
                <h3 className="m-0 text-[17px] font-bold truncate">{p.title}</h3>
                <p className="m-0 mt-1 text-sm text-ink-soft line-clamp-2">{plainText(p.body)}</p>
                <div className="mt-2 text-xs text-muted">
                  {(p.author_id && authors[p.author_id]?.name) || '탈퇴한 동문'} · {fmtAgo(p.created_at)} · 댓글 {p.comment_count ?? 0}
                </div>
              </div>
              {thumb && thumbs[thumb] && <img src={thumbs[thumb]} alt="" className="w-20 h-20 md:w-24 md:h-24 rounded-[12px] object-cover shrink-0" />}
            </article>
          </Link>
        )
      })}
    </div>
  )
}
