// =====================================================================
// 기수별 자기소개 자료(정리본)를 명단 + 관리자 전용 보관 표로 넣습니다.
//
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
//     node scripts/import-roster.mjs <people.json> <사진 폴더(profiles/ 가 있는 곳)> [--run]
//
// --run 없이 실행하면 무엇을 넣을지 보여 주기만 합니다(아무것도 바꾸지 않음).
// 서비스 키는 이 컴퓨터에서만 쓰고, 저장소나 화면 코드에 넣지 마세요.
// people.json 에는 개인 연락처가 있어서 저장소에 올리지 않습니다.
// 이미 같은 이름·기수가 명단에 있으면 그 줄에 붙이고, 보관 자료가 있으면 건너뜁니다.
// =====================================================================
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const [file, dir, flag] = process.argv.slice(2)
if (!file || !dir) { console.error('사용법: node scripts/import-roster.mjs <people.json> <폴더> [--run]'); process.exit(1) }
const RUN = flag === '--run'
const { people, merge = {}, no_email = [] } = JSON.parse(readFileSync(file, 'utf8'))

// 기수 두 곳에 나오는 같은 사람: 뒤의 id → 앞의 id (처음 입학한 기수로 한 줄)
const MERGE = { 'c6-138': 'c1-003', 'c4-074': 'c1-013', 'c5-105': 'c2-022', 'c6-140': 'c2-037', 'c7-185': 'c5-100', 'c7-186': 'c5-102', ...merge }
// 두 사람이 같은 이메일을 적은 경우: 확인 전까지 이메일을 넣지 않음
const NO_EMAIL = new Set(['c7-146', 'c7-184', ...no_email])

const byId = Object.fromEntries(people.map((p) => [p.id, p]))
// 석사·박사: 과정에 '박사'가 있거나 학번 5~6번째 자리가 65 (0009 enrollments)
const degreeOf = (p) => (/박사/.test(p.program ?? '') || /^\d{4}65/.test(p.student_id ?? '') ? 'phd' : 'master')
// 두 번째 기수의 과정. 자료에 과정이 없으면 석사 뒤 다시 들어온 것으로 보고 박사로 넣고 확인 필요 표시를 남겨요.
const laterDegree = (p) => (p.program || /^\d{4}6[15]/.test(p.student_id ?? '') ? degreeOf(p) : 'phd')
const rows = people.filter((p) => !MERGE[p.id]).map((p) => {
  const others = Object.entries(MERGE).filter(([, to]) => to === p.id).map(([from]) => byId[from])
  let source = `${p.cohort}기 자기소개 PPT, 슬라이드 ${p.slides.join(',')}`
  if (others.length) source += ' / 같은 사람: ' + others.map((o) => `${o.cohort}기 슬라이드 ${o.slides.join(',')}`).join(', ')
  return {
    key: p.id,
    roster: { name: p.name.replace(/\(.*\)/, '').trim(), cohort: p.cohort, email: NO_EMAIL.has(p.id) ? null : (p.email || null) },
    prefill: {
      source, student_id: p.student_id || null, program: p.program || null, phone: p.phone || null,
      company: p.company || null, title: p.title || null, advisor: p.advisor || null, lab: p.lab || null,
      career: p.career ? p.career.slice(0, 4000) : null, bio: p.bio ? p.bio.slice(0, 4000) : null, links: p.links || [],
    },
    photo: p.photo ? join(dir, p.photo) : null,
    programs: [
      { cohort: p.cohort, degree: degreeOf(p), student_id: p.student_id || null, note: null },
      ...others.map((o) => ({ cohort: o.cohort, degree: laterDegree(o), student_id: o.student_id || null,
        note: o.program && !/확인/.test(o.program) ? null : '자기소개 자료로 추정, 확인 필요' })),
    ],
  }
})

console.log(`명단 ${rows.length}명, 사진 ${rows.filter((r) => r.photo).length}장, 이메일 ${rows.filter((r) => r.roster.email).length}개`)
if (!RUN) { console.log('미리 보기만 했어요. 넣으려면 --run 을 붙이세요.'); process.exit(0) }

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) { console.error('SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요해요'); process.exit(1) }
const sb = createClient(url, key, { auth: { persistSession: false } })
const batch = new Date().toISOString().slice(0, 7)
let made = 0, skipped = 0

for (const r of rows) {
  let { data: found } = await sb.from('roster').select('id').eq('cohort', r.roster.cohort).eq('name', r.roster.name).maybeSingle()
  const fresh = !found   // 이번에 새로 넣은 명단 줄일 때만 첫 과정의 학위를 맞춰요(관리자가 고친 값은 그대로)
  if (!found) {
    const res = await sb.from('roster').insert(r.roster).select('id').single()
    if (res.error && /duplicate key/.test(res.error.message)) {
      console.warn(`이메일이 이미 명단에 있어 이메일 없이 넣어요: ${r.roster.name} (${r.roster.cohort}기)`)
      const again = await sb.from('roster').insert({ ...r.roster, email: null }).select('id').single()
      if (again.error) throw again.error
      found = again.data
    } else if (res.error) throw res.error
    else found = res.data
  }
  // 과정: 명단 줄을 넣으면 첫 기수 석사 한 줄이 자동으로 생겨요. 학위를 맞추고 두 번째 기수를 더해요.
  for (const g of r.programs) {
    const { data: ex } = await sb.from('enrollments').select('id').eq('roster_id', found.id).eq('cohort', g.cohort).maybeSingle()
    if (ex && !fresh) continue
    const res = ex
      ? await sb.from('enrollments').update({ degree: g.degree, student_id: g.student_id }).eq('id', ex.id)
      : await sb.from('enrollments').insert({ roster_id: found.id, ...g })
    if (res.error) throw res.error
  }
  const { data: has } = await sb.from('roster_prefill').select('roster_id').eq('roster_id', found.id).maybeSingle()
  if (has) { skipped++; continue }
  let photo_path = null
  if (r.photo) {
    photo_path = `import/${batch}/${found.id}-${randomBytes(6).toString('hex')}.jpg`
    const up = await sb.storage.from('photos').upload(photo_path, readFileSync(r.photo), { contentType: 'image/jpeg' })
    if (up.error) throw up.error
  }
  const ins = await sb.from('roster_prefill').insert({ roster_id: found.id, ...r.prefill, photo_path })
  if (ins.error) throw ins.error
  made++
}
console.log(`넣음 ${made}명, 이미 있어 건너뜀 ${skipped}명`)
