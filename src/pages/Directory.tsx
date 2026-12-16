import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { members } from '../lib/api'
import { COHORTS, FIELD_OPTIONS } from '../lib/types'
import { DirectoryTabs } from '../components/DirectoryTabs'
import { Avatar, Chip, Empty, ErrorText, PageTitle, Spinner, Tag, useAsync } from '../components/ui'

export function Directory() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [cohort, setCohort] = useState<number | undefined>()
  const [field, setField] = useState<string | undefined>()
  const [mentor, setMentor] = useState(false)
  const [contact, setContact] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const activeFilters = [cohort, field, mentor, contact].filter(Boolean).length
  const query = params.get('q') ?? ''
  const { data, loading, error } = useAsync(() => members.directory({ cohort, field, mentor, q: query }), [cohort, field, mentor, query])
  const list = (data ?? []).filter((m) => !contact || m.phone || m.email)
  // 아직 가입하지 않은 같은 기수 동문: 이름·사진만. 분야·멘토·연락처 조건이 걸리면 숨깁니다.
  const preview = useAsync(() => members.rosterPreview().catch(() => []), [])
  const waiting = (field || mentor || contact) ? [] : (preview.data ?? [])
    .filter((p) => (!cohort || p.cohort === cohort) && (!query || p.name.replace(/\s/g, '').includes(query.replace(/\s/g, ''))))

  return (
    <div className="flex flex-col gap-5">
      <DirectoryTabs />
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setParams(q ? { q } : {}) }}>
        <label className="flex-1 flex items-center gap-2.5 bg-paper rounded-[16px] px-5 h-14 text-muted">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <span className="sr-only">검색</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름, 회사, 직함" className="border-0 outline-0 bg-transparent w-full text-base text-ink" />
        </label>
        <button type="button" aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters(!showFilters)}
          className="md:hidden shrink-0 h-14 px-5 rounded-[16px] bg-paper text-ink-soft cursor-pointer">필터{activeFilters ? ` ${activeFilters}` : ''}</button>
      </form>
    <div className="flex flex-wrap gap-7 items-start">
      <aside id="filters" className={`${showFilters ? 'flex' : 'hidden'} md:flex flex-[1_1_260px] bg-paper rounded-[24px] p-5 flex-col gap-5`}>
        <div>
          <div className="font-bold mb-2.5">기수</div>
          <div className="grid grid-cols-5 md:grid-cols-3 gap-1.5">
            <Chip active={!cohort} onClick={() => setCohort(undefined)} className="justify-center">전체</Chip>
            {COHORTS.map((c) => <Chip key={c} active={cohort === c} onClick={() => setCohort(c)} className="justify-center">{c}기</Chip>)}
          </div>
        </div>
        <div>
          <div className="font-bold mb-2.5">관심 분야</div>
          <div className="flex flex-wrap gap-1.5">
            {FIELD_OPTIONS.map((f) => <Chip key={f} active={field === f} onClick={() => setField(field === f ? undefined : f)}>{f}</Chip>)}
          </div>
        </div>
        <label className="flex items-center gap-2.5 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-forest" checked={mentor} onChange={(e) => setMentor(e.target.checked)} /> 멘토 가능한 동문만</label>
        <label className="flex items-center gap-2.5 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-forest" checked={contact} onChange={(e) => setContact(e.target.checked)} /> 연락처 공개한 동문만</label>
      </aside>

      <section className="flex-[999_1_560px] min-w-0 flex flex-col gap-4">
        <PageTitle sub={`${list.length}명`}>{[cohort && `${cohort}기`, field, mentor && '멘토 가능'].filter(Boolean).join(' · ') || '동문 명부'}</PageTitle>
        <ErrorText error={error} />
        {loading ? <Spinner /> : list.length === 0 ? <Empty>조건에 맞는 동문이 없어요.</Empty> : (
          <div className="flex flex-col gap-3">
            {list.map((m) => (
              <Link key={m.id} to={`/members/${m.id}`} className="no-underline text-ink">
                <article className="bg-paper rounded-[24px] p-4 md:p-5 flex items-center gap-4 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(22,22,29,0.08)] transition">
                  <Avatar name={m.name} path={m.photo_path} size={60} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[17px] font-bold">{m.name}</span>
                      <span className="text-sm text-muted">{m.cohort}기</span>
                      {m.mentor && <Tag tone="forest">멘토 가능</Tag>}
                    </div>
                    <div className="text-sm text-ink-soft truncate">{[m.company, m.title].filter(Boolean).join(' · ') || ' '}</div>
                    {m.fields.length > 0 && <div className="flex flex-wrap gap-1 mt-1.5">{m.fields.slice(0, 4).map((f) => <Tag key={f}>{f}</Tag>)}</div>}
                  </div>
                </article>
              </Link>
            ))}
          </div>
        )}
        {waiting.length > 0 && (
          <div className="flex flex-col gap-3 mt-4">
            <div>
              <h2 className="text-lg font-bold">아직 가입 전인 동문 <span className="text-muted font-normal text-sm">{waiting.length}명</span></h2>
              <p className="text-sm text-muted">같은 기수 자기소개 자료의 이름과 사진만 보여요. 가입하면 본인이 정한 공개 범위를 따라요.</p>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {waiting.map((p) => (
                <div key={p.roster_id} className="bg-paper rounded-[20px] p-3 flex flex-col items-center gap-2 text-center">
                  <Avatar name={p.name} path={p.photo_path} size={64} />
                  <div className="text-sm font-bold leading-tight">{p.name}</div>
                  <div className="text-xs text-muted">{p.cohort}기 · 가입 전</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
    </div>
  )
}
