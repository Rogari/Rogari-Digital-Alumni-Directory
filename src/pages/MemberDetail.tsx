import { Link, useParams } from 'react-router-dom'
import { members } from '../lib/api'
import { fmtAgo, fmtPrograms } from '../lib/format'
import { Avatar, Card, Empty, Spinner, Tag, useAsync } from '../components/ui'

function safeUrl(u: string) {
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null } catch { return null }
}

export function MemberDetail() {
  const { id } = useParams()
  const { data: m, loading } = useAsync(() => members.get(id!), [id])
  if (loading) return <Spinner />
  if (!m) return <Empty>동문을 찾지 못했어요.</Empty>
  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-4">
      <Link to="/directory">← 명부로</Link>
      <Card className="flex flex-col items-center text-center gap-2 p-8">
        <Avatar name={m.name} path={m.photo_path} size={112} />
        <h1 className="m-0 mt-2 font-display text-[28px]">{m.name}</h1>
        <div className="text-muted">{fmtPrograms(m.programs, m.cohort)}{m.role === 'admin' ? ' · 운영진' : ''}</div>
        {(m.company || m.title) && <div className="text-ink-soft">{[m.company, m.title].filter(Boolean).join(' · ')}</div>}
        <div className="flex flex-wrap gap-1.5 justify-center mt-1">
          {m.mentor && <Tag>멘토 가능</Tag>}
          {m.fields.map((f) => <Tag key={f}>{f}</Tag>)}
        </div>
      </Card>
      {m.bio && <Card><div className="font-bold mb-1.5">소개</div><p className="m-0 whitespace-pre-wrap leading-relaxed">{m.bio}</p></Card>}
      <Card>
        <div className="font-bold mb-2">연락처</div>
        {m.email || m.phone ? (
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
            {m.email && <li>이메일 <a href={`mailto:${m.email}`}>{m.email}</a></li>}
            {m.phone && <li>전화 <a href={`tel:${m.phone}`}>{m.phone}</a></li>}
          </ul>
        ) : <p className="m-0 text-muted text-sm">공개한 연락처가 없어요.</p>}
      </Card>
      {m.links && m.links.length > 0 && (
        <Card>
          <div className="font-bold mb-2">링크</div>
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
            {m.links.map((l, i) => { const u = safeUrl(l.url); return u && <li key={i}><a href={u} target="_blank" rel="noopener noreferrer">{l.label || u}</a></li> })}
          </ul>
        </Card>
      )}
      <p className="text-xs text-muted text-center">프로필 업데이트 {fmtAgo(m.updated_at)}{m.last_confirmed_at ? ` · 최근 확인 ${fmtAgo(m.last_confirmed_at)}` : ''}</p>
    </div>
  )
}
