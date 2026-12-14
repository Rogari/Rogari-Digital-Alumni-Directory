import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { posts } from '../lib/api'
import { BOARD_LABEL, type Board } from '../lib/types'
import { PostList } from '../components/PostList'
import { Button, Chip, ErrorText, Input, PageTitle, Spinner, useAsync } from '../components/ui'

const BOARDS = Object.keys(BOARD_LABEL) as Board[]

export function BoardPage() {
  const [params, setParams] = useSearchParams()
  const board = (params.get('b') as Board | null) ?? undefined
  const q = params.get('q') ?? ''
  const [text, setText] = useState(q)
  const { data, loading, error } = useAsync(() => posts.list({ board, q }), [board, q])

  const go = (b?: Board, query = q) => {
    const next: Record<string, string> = {}
    if (b) next.b = b
    if (query) next.q = query
    setParams(next)
  }

  return (
    <div className="max-w-3xl mx-auto">
      <PageTitle sub="동문들의 소식과 모임 이야기" action={<Link to={`/posts/new${board ? `?b=${board}` : ''}`} className="no-underline"><Button>글쓰기</Button></Link>}>이야기</PageTitle>
      <div className="flex flex-wrap gap-1.5 mb-3">
        <Chip active={!board} onClick={() => go(undefined)}>전체</Chip>
        {BOARDS.map((b) => <Chip key={b} active={board === b} onClick={() => go(b)}>{BOARD_LABEL[b]}</Chip>)}
      </div>
      <form className="mb-4" onSubmit={(e) => { e.preventDefault(); go(board, text) }}>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="제목이나 내용으로 검색" aria-label="글 검색" className="rounded-full" />
      </form>
      <ErrorText error={error} />
      {loading ? <Spinner /> : <PostList posts={data ?? []} showBoard={!board} />}
    </div>
  )
}
