import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { IconSearch } from '@tabler/icons-react'
import { members } from '../lib/api'
import { COHORTS, DEGREE_LABEL, FIELD_OPTIONS, type Degree, type DirectoryEntry, type Visibility } from '../lib/types'
import { fmtPrograms, matchProgram } from '../lib/format'
import { DirectoryTabs } from '../components/DirectoryTabs'
import { Avatar, Chip, Empty, ErrorText, Segmented, Spinner, Tag, useAsync } from '../components/ui'

type View = 'card' | 'list'
const norm = (s: string) => s.replace(/\s/g, '').toLowerCase()
const SCOPE: Record<Visibility, string> = { all: '전체 동문 공개', cohort: '같은 기수만', private: '나만 보기' }

/** 이 값이 누구에게 보이는지. 값이 보일 때만 범위가 와요. */
function Scope({ v }: { v?: Visibility | null }) {
  return v ? <span className="shrink-0 text-[13px] text-muted">{SCOPE[v]}</span> : null
}

export function Directory() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  // 조건은 주소에 둬요. 동문 프로필을 보고 돌아오거나 홈의 '자주 찾는 분야'에서 넘어와도 그대로예요.
  const cohort = Number(params.get('cohort')) || undefined
  const field = params.get('field') ?? undefined
  const degree = (params.get('degree') as Degree | null) ?? undefined
  const mentor = params.get('mentor') === '1'
  const contact = params.get('contact') === '1'
  const setParam = (k: string, v: string | undefined, replace = true) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace })
  }
  const here = { directory: params.size ? `?${params}` : '' }
  const [showFilters, setShowFilters] = useState(false)
  const [view, setView] = useState<View>(() => (localStorage.getItem('directory-view') as View | null) ?? 'card')
  const activeFilters = [degree, field, mentor, contact].filter(Boolean).length
  const query = params.get('q') ?? ''
  useEffect(() => setQ(query), [query])
  const { data, loading, error } = useAsync(() => members.directory({ cohort, field, mentor, q: query }), [cohort, field, mentor, query])
  // 학위를 고르면 그 학위로 다닌 기수만 봐요. 4기 탭에서 박사를 고르면 4기 박사만이에요.
  const list = (data ?? []).filter((m) => (!contact || m.phone || m.email) && (!degree || matchProgram(m.programs, m.cohort, { cohort, degree })))
  // 아직 가입하지 않은 동문: 이름·사진만. 분야·멘토·연락처 조건이 걸리면 숨깁니다.
  const preview = useAsync(() => members.rosterPreview().catch(() => []), [])
  const waiting = (field || mentor || contact) ? [] : (preview.data ?? [])
    .filter((p) => matchProgram(p.programs, p.cohort, { cohort, degree }) && (!query || norm(p.name).includes(norm(query))))
  const summary = [cohort ? `${cohort}기${degree ? ` ${DEGREE_LABEL[degree]}` : ''}에서` : degree ? `${DEGREE_LABEL[degree]}에서` : '', query ? `"${query}" 검색` : '', field, mentor ? '멘토 가능' : '', contact ? '연락처 공개' : ''].filter(Boolean).join(', ')

  const changeView = (v: View) => { setView(v); localStorage.setItem('directory-view', v) }
  const tab = (active: boolean) => `shrink-0 h-11 px-3 md:px-4 -mb-px border-b-[3px] cursor-pointer text-[15px] ${active ? 'border-clay text-clay-dark font-bold' : 'border-transparent text-ink-soft hover:text-ink'}`

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-[23px] md:text-[30px]">동문 찾기</h1>
          <p className="m-0 mt-1 text-[15px] text-muted">이름, 회사, 직함, 연구 분야로 찾아요.</p>
        </div>
        <DirectoryTabs />
      </div>

      <form className="flex gap-2" role="search" onSubmit={(e) => { e.preventDefault(); setParam('q', q, false) }}>
        <label className="flex-1 min-w-0 flex items-center gap-2.5 bg-paper border-[1.5px] border-line-strong focus-within:border-clay rounded-[12px] px-4 h-14 text-muted">
          <IconSearch size={20} stroke={2} aria-hidden="true" />
          <span className="sr-only">동문 검색</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름, 회사, 연구 분야" className="border-0 outline-0 bg-transparent w-full text-base text-ink placeholder:text-muted" />
        </label>
        <button type="button" aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters(!showFilters)}
          className="md:hidden shrink-0 h-14 px-5 rounded-[12px] bg-paper border border-line-strong text-ink cursor-pointer">필터{activeFilters ? ` ${activeFilters}` : ''}</button>
      </form>

      {/* 기수 색인 (Tabs) */}
      <div role="tablist" aria-label="기수" className="flex overflow-x-auto border-b border-line">
        <button type="button" role="tab" aria-selected={!cohort} className={tab(!cohort)} onClick={() => setParam('cohort', undefined)}>전체</button>
        {COHORTS.map((c) => <button key={c} type="button" role="tab" aria-selected={cohort === c} className={tab(cohort === c)} onClick={() => setParam('cohort', String(c))}>{c}기</button>)}
      </div>

      <div id="filters" className={`${showFilters ? 'flex' : 'hidden'} md:flex flex-col gap-3`}>
        <div className="flex flex-wrap gap-2" aria-label="연구 분야">
          {FIELD_OPTIONS.map((f) => <Chip key={f} active={field === f} onClick={() => setParam('field', field === f ? undefined : f)}>{f}</Chip>)}
        </div>
        <div className="flex flex-wrap gap-2">
          {(['master', 'phd'] as const).map((d) => <Chip key={d} active={degree === d} onClick={() => setParam('degree', degree === d ? undefined : d)}>{DEGREE_LABEL[d]}</Chip>)}
          <Chip active={mentor} onClick={() => setParam('mentor', mentor ? undefined : '1')}>멘토 가능</Chip>
          <Chip active={contact} onClick={() => setParam('contact', contact ? undefined : '1')}>연락처 공개만</Chip>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-[15px] text-ink-soft" role="status">{summary ? `${summary}, ` : ''}<b className="text-ink">{list.length}명</b></p>
        <Segmented label="보기 방식" value={view} onChange={changeView} options={[{ value: 'card', label: '명함 보기' }, { value: 'list', label: '목록 보기' }]} />
      </div>

      <ErrorText error={error} />
      {loading ? <Spinner /> : list.length === 0 ? <Empty>조건에 맞는 동문이 없어요.</Empty> : view === 'card' ? (
        <ul className="m-0 p-0 list-none grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-4">
          {list.map((m) => <li key={m.id}><MemberCard m={m} query={query} field={field} here={here} /></li>)}
        </ul>
      ) : (
        <ul className="m-0 p-0 list-none bg-paper rounded-[16px] px-4 md:px-5">
          {list.map((m) => (
            <li key={m.id} className="border-t border-line first:border-t-0">
              <Link to={`/members/${m.id}`} state={here} className="no-underline text-ink hover:text-clay-dark flex items-center gap-3 min-h-14 py-2">
                <Avatar name={m.name} path={m.photo_path} size={40} />
                <span className="font-bold shrink-0">{m.name}</span>
                <span className="text-sm text-muted shrink-0">{fmtPrograms(m.programs, m.cohort)}</span>
                <span className="text-sm text-ink-soft truncate flex-1">{[m.company, m.title].filter(Boolean).join(', ')}</span>
                {m.mentor && <Tag>멘토 가능</Tag>}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {waiting.length > 0 && (
        <section className="flex flex-col gap-3 mt-4" aria-labelledby="waiting">
          <div>
            <h2 id="waiting" className="m-0 text-[19px]">아직 가입 전인 동문 <span className="text-muted font-normal text-sm font-sans">{waiting.length}명</span></h2>
            <p className="m-0 mt-1 text-sm text-muted">기수별 자기소개 자료의 이름과 사진만 보여요. 가입하면 본인이 정한 공개 범위를 따라요.</p>
          </div>
          <ul className="m-0 p-0 list-none grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {waiting.map((p) => (
              <li key={p.roster_id} className="bg-paper rounded-[16px] p-3 flex flex-col items-center gap-2 text-center">
                <Avatar name={p.name} path={p.photo_path} size={64} />
                <div className="text-sm font-bold leading-tight">{p.name}</div>
                <div className="text-[13px] text-muted">{fmtPrograms(p.programs, p.cohort)}, 가입 전</div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** 명함 모양 동문 카드. 검색어나 고른 분야와 맞은 분야 배지만 파랗게 보여요. */
function MemberCard({ m, query, field, here }: { m: DirectoryEntry; query: string; field?: string; here: { directory: string } }) {
  const s = norm(query)
  const matched = (f: string) => f === field || (!!s && norm(f).includes(s))
  return (
    <Link to={`/members/${m.id}`} state={here} className="no-underline text-ink hover:text-ink block h-full">
      <article className="bg-paper rounded-[16px] p-5 flex flex-col gap-3 h-full hover:bg-sand transition">
        <div className="flex items-center gap-3.5">
          <Avatar name={m.name} path={m.photo_path} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[17px] font-bold">{m.name}</span>
              <span className="text-sm text-muted">{fmtPrograms(m.programs, m.cohort)}</span>
              {m.mentor && <Tag>멘토 가능</Tag>}
            </div>
            <div className="text-sm text-ink-soft truncate">{[m.company, m.title].filter(Boolean).join(', ') || ' '}</div>
          </div>
        </div>
        {m.fields.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {m.fields.slice(0, 4).map((f) => <Tag key={f} tone={matched(f) ? 'clay' : 'sand'}>{f}</Tag>)}
          </div>
        )}
        {(m.email || m.phone) && (
          <div className="mt-auto pt-3 border-t border-line flex flex-col gap-0.5 text-sm text-ink-soft">
            {m.email && <span className="flex justify-between gap-3"><span className="truncate">{m.email}</span><Scope v={m.email_scope} /></span>}
            {m.phone && <span className="flex justify-between gap-3"><span>{m.phone}</span><Scope v={m.phone_scope} /></span>}
          </div>
        )}
      </article>
    </Link>
  )
}
