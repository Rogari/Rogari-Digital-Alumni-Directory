import { Link, useParams } from 'react-router-dom'
import { faculty } from '../lib/api'
import { Avatar, Card, Empty, ErrorText, PageTitle, Spinner, Tag, useAsync } from '../components/ui'
import { DirectoryTabs } from '../components/DirectoryTabs'

function safeUrl(u: string | null) {
  if (!u) return null
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null } catch { return null }
}

export function FacultyList() {
  const { data, loading, error } = useAsync(() => faculty.list(), [])
  const list = data ?? []
  return (
    <div className="flex flex-col gap-5">
      <DirectoryTabs />
      <PageTitle sub={`${list.length}명`}>교수진</PageTitle>
      <ErrorText error={error} />
      {loading ? <Spinner /> : list.length === 0 ? <Empty>아직 등록된 교수진이 없어요.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((f) => (
            <Link key={f.id} to={`/faculty/${f.id}`} className="no-underline text-ink">
              <article className="bg-paper rounded-[24px] p-4 md:p-5 flex items-center gap-4 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(22,22,29,0.08)] transition h-full">
                <Avatar name={f.name} path={f.photo_path} size={60} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[17px]">{f.name}</span>
                    {f.position && <span className="text-sm text-muted">{f.position}</span>}
                  </div>
                  {f.lab && <div className="text-sm text-ink-soft truncate">{f.lab}</div>}
                  {f.fields.length > 0 && <div className="flex flex-wrap gap-1.5 mt-1.5">{f.fields.slice(0, 3).map((x) => <Tag key={x}>{x}</Tag>)}</div>}
                </div>
              </article>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export function FacultyDetail() {
  const { id } = useParams()
  const { data: f, loading } = useAsync(() => faculty.get(Number(id)), [id])
  if (loading) return <Spinner />
  if (!f) return <Empty>교수님 정보를 찾지 못했어요.</Empty>
  const home = safeUrl(f.homepage)
  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-4">
      <Link to="/faculty">← 교수진으로</Link>
      <Card className="flex flex-col items-center text-center gap-2 p-8">
        <Avatar name={f.name} path={f.photo_path} size={112} />
        <h1 className="m-0 mt-2 font-display text-[28px]">{f.name}</h1>
        <div className="text-muted">{['교수진', f.position].filter(Boolean).join(' · ')}</div>
        {f.lab && <div className="text-ink-soft">{f.lab}</div>}
        {f.fields.length > 0 && <div className="flex flex-wrap gap-1.5 justify-center mt-1">{f.fields.map((x) => <Tag key={x}>{x}</Tag>)}</div>}
      </Card>
      {f.bio && <Card><div className="font-bold mb-1.5">소개</div><p className="m-0 whitespace-pre-wrap leading-relaxed">{f.bio}</p></Card>}
      <p className="m-0 text-xs text-muted text-center">교수님 본인 동의 또는 학교에 공개된 정보로 올렸어요. 정정·삭제 요청은 운영진에게 알려 주세요.</p>
      {(f.email || home) && (
        <Card>
          <div className="font-bold mb-2">연락처</div>
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
            {f.email && <li>이메일 <a href={`mailto:${f.email}`}>{f.email}</a></li>}
            {home && <li>홈페이지 <a href={home} target="_blank" rel="noopener noreferrer">{home}</a></li>}
          </ul>
        </Card>
      )}
    </div>
  )
}
