// =====================================================================
// 데이터 접근 모듈
// Supabase 를 부르는 코드는 이 파일에만 둡니다. 다른 서버로 옮길 때
// 이 파일과 storage 부분만 고치면 화면 코드는 그대로 씁니다.
// =====================================================================
import { createClient, type Session } from '@supabase/supabase-js'
import type {
  AdminLog, Board, ConsentChoice, ConsentRecord, Faculty, FacultyConsentStatus, FacultyConsentView, FacultyInput, CalendarEvent, Comment, DirectoryEntry, Group, GroupContents, GroupInvite, GroupMember, Invite,
  Member, MemberHistory, NotifyPrefs, Post, PostPhoto, Privacy, Report, RosterEntry, RosterPrefill, RosterPreview, RsvpStatus, Usage,
  Degree, Enrollment, Program,
} from './types'
import { koError } from './errors'
import { plainText, searchPattern } from './richtext'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key)

const sb = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
})

const BUCKET = 'photos'

type DataOf<R> = R extends { data: infer D } ? D : undefined
function check<R extends { error: { message: string } | null }>(res: R): NonNullable<DataOf<R>> {
  if (res.error) throw new Error(koError(res.error))
  return (res as { data?: unknown }).data as NonNullable<DataOf<R>>
}

function appUrl() {
  return window.location.origin + import.meta.env.BASE_URL
}

// ---------------------------------------------------------------------
// 로그인
// ---------------------------------------------------------------------
export const auth = {
  async session(): Promise<Session | null> {
    return check(await sb.auth.getSession()).session
  },
  onChange(cb: (s: Session | null) => void) {
    const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s))
    return () => data.subscription.unsubscribe()
  },
  async google() {
    check(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appUrl() } }))
  },
  async sendEmailCode(email: string) {
    check(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: appUrl() } }))
  },
  async verifyEmailCode(email: string, token: string) {
    check(await sb.auth.verifyOtp({ email, token, type: 'email' }))
  },
  async signInWithPassword(email: string, password: string) {
    check(await sb.auth.signInWithPassword({ email, password }))
  },
  /** 로그인한 상태에서 비밀번호를 정하거나 바꿉니다. 다음부터 코드 없이 로그인할 수 있어요. */
  async setPassword(password: string) {
    const { error } = await sb.auth.updateUser({ password, data: { has_password: true } })
    if (error) {
      if (/same.*password|different from the old/i.test(error.message)) throw new Error('지금 쓰는 비밀번호와 달라야 해요')
      if (/weak|at least|characters/i.test(error.message)) throw new Error('비밀번호가 너무 쉬워요. 8자 이상으로 영문과 숫자를 섞어 주세요')
      if (/reauthenticat/i.test(error.message)) throw new Error('보안을 위해 로그아웃 후 코드로 다시 로그인한 뒤 바꿔 주세요')
      throw new Error(koError(error))
    }
  },
  async signOut(everywhere = false) {
    check(await sb.auth.signOut({ scope: everywhere ? 'global' : 'local' }))
  },
  async providers(): Promise<string[]> {
    const { data } = await sb.auth.getUser()
    return (data.user?.identities ?? []).map((i) => i.provider)
  },
}

// ---------------------------------------------------------------------
// 가입과 본인 확인
// ---------------------------------------------------------------------
export const signup = {
  async bootstrap(): Promise<Member> {
    return check(await sb.rpc('bootstrap_member')) as Member
  },
  /** 약관·처리방침 동의를 버전과 함께 기록합니다. 선택 동의를 빼면 선택 항목이 지워져요. */
  async consent(version: string, c: ConsentChoice) {
    check(await sb.rpc('record_consent', { p_version: version, p_terms: c.terms, p_privacy: c.privacy, p_age14: c.age14, p_optional: c.optional }))
  },
  async consents(): Promise<ConsentRecord[]> {
    return check(await sb.from('consent_log').select('id, version, terms, privacy, age14, optional_profile, agreed_at')
      .order('agreed_at', { ascending: false }).limit(20)) as ConsentRecord[]
  },
  async submit(name: string, cohort: number, consent: boolean, degree: Degree = 'master') {
    check(await sb.rpc('submit_signup', { p_name: name, p_cohort: cohort, p_consent: consent, p_degree: degree }))
  },
  /** 명단 이메일로 6자리 코드를 보냅니다. 가려진 이메일 주소를 돌려줍니다. */
  async sendRosterCode(name: string, cohort: number): Promise<string> {
    const { data, error } = await sb.functions.invoke('send-roster-code', { body: { name, cohort } })
    if (error) {
      let msg = koError(error)
      try {
        const body = await (error as { context?: Response }).context?.json()
        if (body?.error) msg = body.error
      } catch { /* 본문 없음 */ }
      throw new Error(msg)
    }
    return (data as { masked: string }).masked
  },
  async verifyRosterCode(code: string): Promise<boolean> {
    return check(await sb.rpc('verify_roster_code', { p_code: code })) as boolean
  },
  async redeemInvite(code: string): Promise<boolean> {
    return check(await sb.rpc('redeem_invite', { p_code: code })) as boolean
  },
  async requestManual(note: string) {
    check(await sb.rpc('request_manual_approval', { p_note: note }))
  },
}

// ---------------------------------------------------------------------
// 사진 저장소. 표에는 경로만 저장하고, 볼 때마다 짧게 유효한 주소를 받습니다.
// ---------------------------------------------------------------------
const signedCache = new Map<string, { url: string; exp: number }>()

export const storage = {
  async upload(path: string, blob: Blob) {
    check(await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: false }))
    return path
  },
  async urls(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
    const now = Date.now()
    const out: Record<string, string> = {}
    const need: string[] = []
    for (const p of new Set(paths.filter((x): x is string => !!x))) {
      const c = signedCache.get(p)
      if (c && c.exp > now + 60_000) out[p] = c.url
      else need.push(p)
    }
    if (need.length) {
      const data = check(await sb.storage.from(BUCKET).createSignedUrls(need, 3600))
      for (const d of data) {
        if (d.signedUrl && d.path) {
          out[d.path] = d.signedUrl
          signedCache.set(d.path, { url: d.signedUrl, exp: now + 3600_000 })
        }
      }
    }
    return out
  },
  async remove(paths: string[]) {
    if (paths.length) check(await sb.storage.from(BUCKET).remove(paths))
  },
  async removeMine(uid: string, folders: ('profiles' | 'posts')[] = ['profiles', 'posts']) {
    for (const folder of folders.map((f) => `${f}/${uid}`)) {
      const list = check(await sb.storage.from(BUCKET).list(folder, { limit: 1000 }))
      if (list.length) check(await sb.storage.from(BUCKET).remove(list.map((f) => `${folder}/${f.name}`)))
    }
  },
}

// ---------------------------------------------------------------------
// 회원, 명부, 프로필
// ---------------------------------------------------------------------
export type ProfilePatch = Partial<Pick<Member,
  'name' | 'cohort' | 'email' | 'phone' | 'company' | 'title' | 'fields' | 'bio' | 'links' | 'photo_path' | 'mentor' | 'last_confirmed_at'>>

export const members = {
  async me(uid: string): Promise<Member> {
    return check(await sb.from('members').select('*').eq('id', uid).single()) as Member
  },
  async update(uid: string, patch: ProfilePatch) {
    check(await sb.from('members').update(patch).eq('id', uid))
  },
  async privacy(uid: string): Promise<Privacy> {
    return check(await sb.from('member_privacy').select('*').eq('member_id', uid).single()) as Privacy
  },
  async setPrivacy(uid: string, patch: Partial<Omit<Privacy, 'member_id'>>) {
    check(await sb.from('member_privacy').update({ ...patch, updated_at: new Date().toISOString() }).eq('member_id', uid))
  },
  async history(uid: string): Promise<MemberHistory[]> {
    return check(await sb.from('member_history').select('*').eq('member_id', uid)
      .order('changed_at', { ascending: false }).limit(100)) as MemberHistory[]
  },
  async directory(f: { cohort?: number; q?: string; field?: string; mentor?: boolean } = {}): Promise<DirectoryEntry[]> {
    let q = sb.from('directory').select('*').order('cohort').order('name')
    if (f.cohort) q = q.contains('cohorts', [f.cohort])   // 석사 2기·박사 4기면 2기와 4기 탭 모두에
    if (f.mentor) q = q.eq('mentor', true)
    if (f.field) q = q.contains('fields', [f.field])
    const rows = check(await q.limit(500)) as DirectoryEntry[]
    // 검색어는 이름·회사·직함·연구 분야에서 찾아요. 명부가 작아서 받은 뒤 걸러요(공개 범위를 넘은 값은 처음부터 안 와요).
    const s = (f.q ?? '').replace(/\s/g, '').toLowerCase()
    if (!s) return rows
    const hit = (v: string | null | undefined) => !!v && v.replace(/\s/g, '').toLowerCase().includes(s)
    return rows.filter((m) => hit(m.name) || hit(m.company) || hit(m.title) || m.fields.some(hit))
  },
  async recent(limit = 6): Promise<DirectoryEntry[]> {
    return check(await sb.from('directory').select('*').order('updated_at', { ascending: false }).limit(limit)) as DirectoryEntry[]
  },
  async get(id: string): Promise<DirectoryEntry | null> {
    return check(await sb.from('directory').select('*').eq('id', id).maybeSingle()) as DirectoryEntry | null
  },
  async byIds(ids: (string | null)[]): Promise<Record<string, DirectoryEntry>> {
    const uniq = [...new Set(ids.filter((x): x is string => !!x))]
    if (!uniq.length) return {}
    const rows = check(await sb.from('directory').select('id,name,cohort,photo_path').in('id', uniq)) as DirectoryEntry[]
    return Object.fromEntries(rows.map((r) => [r.id, r]))
  },
  /** 내 과정 (석사·박사, 기수). 0009 적용 전이면 빈 목록 */
  async myPrograms(uid: string): Promise<Program[]> {
    const { data } = await sb.from('enrollments').select('cohort, degree').eq('member_id', uid).order('cohort')
    return (data ?? []) as Program[]
  },
  /** 내 기수들 (석사 2기·박사 4기면 [2, 4]). 이 기수들의 방에 들어갈 수 있어요. */
  async myCohorts(uid: string): Promise<number[]> {
    const rows = check(await sb.from('enrollments').select('cohort').eq('member_id', uid).order('cohort')) as { cohort: number }[]
    return [...new Set(rows.map((r) => r.cohort))]
  },
  /** 자기소개 자료에서 가져온 내 내용 (가입·승인 후 본인만) */
  async myPrefill(): Promise<RosterPrefill | null> {
    const rows = check(await sb.rpc('my_prefill')) as RosterPrefill[]
    return rows[0] ?? null
  },
  /** 아직 가입하지 않은 동문 (이름·기수·사진만) */
  async rosterPreview(): Promise<RosterPreview[]> {
    return check(await sb.rpc('roster_preview')) as RosterPreview[]
  },
  /** 가져온 자료를 지웁니다. 사진 파일을 먼저 지우고 보관 줄을 지워요. */
  async discardPrefill(p: RosterPrefill, used: boolean) {
    if (p.photo_path) await storage.remove([p.photo_path])
    check(await sb.rpc('discard_my_prefill', { p_used: used }))
  },
  /** 탈퇴. removeRoster 면 명단에 남는 이름·기수·과정·이메일도 지워 달라고 관리자에게 요청해요. */
  async withdraw(uid: string, removeRoster = false) {
    const pf = await members.myPrefill()   // 탈퇴하면 가져온 자료도 함께 지웁니다. 실패하면 멈춰서 사진 파일이 남지 않게 해요
    if (pf) await members.discardPrefill(pf, false)
    await storage.removeMine(uid)
    check(await sb.rpc('withdraw_self', { p_remove_roster: removeRoster }))
    await sb.auth.signOut({ scope: 'local' })
  },
}

// ---------------------------------------------------------------------
// 게시판
// ---------------------------------------------------------------------
export const posts = {
  async list(f: { board?: Board; groupId?: number | null; cohort?: number; q?: string; limit?: number }): Promise<Post[]> {
    let q = sb.from('posts').select('*, post_photos(*), comments(count)')
      .order('pinned', { ascending: false }).order('created_at', { ascending: false })
    if (f.groupId) q = q.eq('group_id', f.groupId)
    else if (f.cohort) q = q.eq('cohort', f.cohort)
    else q = q.is('group_id', null).is('cohort', null)   // 이야기와 홈에는 전체 글만
    if (f.board) q = q.eq('board', f.board)
    const s = (f.q ?? '').trim().slice(0, 60)
    if (s) {
      const re = `"${searchPattern(s).replace(/[\\"]/g, '\\$&')}"`
      q = q.or(`title.imatch.${re},body.imatch.${re}`)
    }
    const found = check(await q.limit(f.limit ?? (s ? 200 : 50))) as (Post & { comments: { count: number }[] })[]
    // 서식 표시([color=red] 등)에만 걸린 글은 빼요.
    const hit = (v: string) => v.toLowerCase().includes(s.toLowerCase())
    const rows = s ? found.filter((r) => hit(r.title) || hit(plainText(r.body))) : found
    return rows.map((r) => ({ ...r, comment_count: r.comments?.[0]?.count ?? 0 }))
  },
  async get(id: number): Promise<Post | null> {
    return check(await sb.from('posts').select('*, post_photos(*)').eq('id', id).maybeSingle()) as Post | null
  },
  async create(p: { board: Board; title: string; body: string; group_id?: number | null; cohort?: number | null; pinned?: boolean; author_id: string }): Promise<number> {
    const row = check(await sb.from('posts').insert(p).select('id').single()) as { id: number }
    return row.id
  },
  async update(id: number, p: Partial<Pick<Post, 'board' | 'title' | 'body' | 'pinned'>>) {
    check(await sb.from('posts').update(p).eq('id', id))
  },
  /** 사진 파일을 먼저 지우고 글을 지워요. 순서가 바뀌면 파일 지우기가 실패했을 때 저장소에 남아요. */
  async remove(p: Pick<Post, 'id' | 'post_photos'>) {
    await storage.remove((p.post_photos ?? []).flatMap((ph) => [ph.path, ph.thumb_path]))
    check(await sb.from('posts').delete().eq('id', p.id))
  },
  async addPhotos(postId: number, photos: { path: string; thumb_path: string }[], start = 0) {
    if (!photos.length) return
    check(await sb.from('post_photos').insert(photos.map((p, i) => ({ ...p, post_id: postId, sort: start + i }))))
  },
  /** 글에서 사진을 뺍니다. 글 지우기처럼 파일을 먼저 지워요. */
  async removePhotos(photos: PostPhoto[]) {
    if (!photos.length) return
    await storage.remove(photos.flatMap((ph) => [ph.path, ph.thumb_path]))
    check(await sb.from('post_photos').delete().in('id', photos.map((ph) => ph.id)))
  },
  async comments(postId: number): Promise<Comment[]> {
    return check(await sb.from('comments').select('*').eq('post_id', postId).order('created_at')) as Comment[]
  },
  async addComment(postId: number, body: string, uid: string) {
    check(await sb.from('comments').insert({ post_id: postId, body, author_id: uid }))
  },
  async removeComment(id: number) {
    check(await sb.from('comments').delete().eq('id', id))
  },
  async report(target_type: 'post' | 'comment', target_id: number, reason: string, uid: string) {
    check(await sb.from('reports').insert({ target_type, target_id, reason, reporter_id: uid }))
  },
}

// ---------------------------------------------------------------------
// 일정
// ---------------------------------------------------------------------
/** 닫은 소모임의 다가오는 일정은 달력과 홈에 보이지 않게 해요. 소모임 화면에서는 그대로 보여요. */
async function closedGroupIds(): Promise<number[]> {
  return (check(await sb.from('groups').select('id').eq('status', 'closed')) as { id: number }[]).map((g) => g.id)
}

export const events = {
  async range(fromIso: string, toIso: string, groupId?: number): Promise<CalendarEvent[]> {
    let q = sb.from('events').select('*, event_rsvps(*)').gte('starts_at', fromIso).lt('starts_at', toIso).order('starts_at')
    if (groupId) q = q.eq('group_id', groupId)
    const [rows, closed] = await Promise.all([q, groupId ? Promise.resolve<number[]>([]) : closedGroupIds()])
    const now = Date.now()
    return (check(rows) as CalendarEvent[]).filter((e) => !e.group_id || !closed.includes(e.group_id) || new Date(e.starts_at).getTime() < now)
  },
  async upcoming(limit = 5, f: { groupId?: number; cohort?: number } = {}): Promise<CalendarEvent[]> {
    let q = sb.from('events').select('*, event_rsvps(*)').gte('starts_at', new Date(Date.now() - 3 * 3600_000).toISOString())
      .order('starts_at').limit(limit)
    if (f.groupId) q = q.eq('group_id', f.groupId)
    if (f.cohort) q = q.eq('cohort', f.cohort)
    if (!f.groupId && !f.cohort) {
      const closed = await closedGroupIds()
      if (closed.length) q = q.or(`group_id.is.null,group_id.not.in.(${closed.join(',')})`)
    }
    return check(await q) as CalendarEvent[]
  },
  async get(id: number): Promise<CalendarEvent | null> {
    return check(await sb.from('events').select('*, event_rsvps(*)').eq('id', id).maybeSingle()) as CalendarEvent | null
  },
  async create(e: Omit<CalendarEvent, 'id' | 'event_rsvps' | 'created_at'>): Promise<number> {
    return (check(await sb.from('events').insert(e).select('id').single()) as { id: number }).id
  },
  async update(id: number, e: Partial<CalendarEvent>) {
    const { event_rsvps: _r, id: _i, ...rest } = e
    void _r; void _i
    check(await sb.from('events').update(rest).eq('id', id))
  },
  async remove(id: number) {
    check(await sb.from('events').delete().eq('id', id))
  },
  async rsvp(eventId: number, uid: string, status: RsvpStatus | null) {
    if (status === null) check(await sb.from('event_rsvps').delete().eq('event_id', eventId).eq('member_id', uid))
    else check(await sb.from('event_rsvps').upsert({ event_id: eventId, member_id: uid, status, updated_at: new Date().toISOString() }))
  },
}

// ---------------------------------------------------------------------
// 소모임
// ---------------------------------------------------------------------
export const groups = {
  async list(): Promise<Group[]> {
    return check(await sb.from('groups').select('*, group_members(member_id, active)').order('created_at')) as Group[]
  },
  async get(id: number): Promise<Group | null> {
    return check(await sb.from('groups').select('*, group_members(*)').eq('id', id).maybeSingle()) as Group | null
  },
  async create(g: { name: string; description: string; join_policy: Group['join_policy']; uid: string }) {
    check(await sb.from('groups').insert({
      name: g.name, description: g.description, join_policy: g.join_policy, leader_id: g.uid, created_by: g.uid,
    }))
  },
  async update(id: number, patch: Partial<Pick<Group, 'name' | 'description' | 'join_policy' | 'leader_id'>>) {
    check(await sb.from('groups').update(patch).eq('id', id))
  },
  async join(id: number, uid: string, policy: Group['join_policy']) {
    check(await sb.from('group_members').insert({ group_id: id, member_id: uid, active: policy === 'open' }))
  },
  async leave(id: number, uid: string) {
    check(await sb.from('group_members').delete().eq('group_id', id).eq('member_id', uid))
  },
  /** 모임장이 가입 신청을 승인(true) 또는 거절(false) */
  async decide(id: number, uid: string, approve: boolean) {
    check(await sb.rpc('decide_group_join', { p_group: id, p_member: uid, p_approve: approve }))
  },
  /** 모임장이 동문을 초대. 이미 가입 신청한 사람이면 바로 승인돼요. */
  async invite(id: number, uid: string) {
    check(await sb.rpc('invite_to_group', { p_group: id, p_member: uid }))
  },
  async cancelInvite(id: number, uid: string) {
    check(await sb.from('group_invites').delete().eq('group_id', id).eq('member_id', uid))
  },
  /** 모임장은 그 소모임의 초대 전체, 회원은 자기가 받은 초대만 보여요. */
  async invites(id: number): Promise<GroupInvite[]> {
    return check(await sb.from('group_invites').select('*').eq('group_id', id).order('created_at')) as GroupInvite[]
  },
  async myInvites(uid: string): Promise<(GroupInvite & { groups: Pick<Group, 'id' | 'name'> | null })[]> {
    return check(await sb.from('group_invites').select('*, groups(id, name)').eq('member_id', uid).order('created_at', { ascending: false })) as (GroupInvite & { groups: Pick<Group, 'id' | 'name'> | null })[]
  },
  async respondInvite(id: number, accept: boolean) {
    check(await sb.rpc('respond_group_invite', { p_group: id, p_accept: accept }))
  },
  /** 모임장이나 관리자가 소모임을 닫습니다. 지난 글은 멤버에게 남아요. 다시 여는 것은 admin.setGroupStatus 예요. */
  async close(id: number) {
    check(await sb.rpc('close_group', { p_group: id }))
  },
  async mine(uid: string): Promise<GroupMember[]> {
    return check(await sb.from('group_members').select('*').eq('member_id', uid)) as GroupMember[]
  },
}

// ---------------------------------------------------------------------
// 관리자
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// 교수진 (읽기: 승인된 회원, 쓰기: 관리자)
// ---------------------------------------------------------------------
export const faculty = {
  async list(): Promise<Faculty[]> {
    return check(await sb.from('faculty').select('*').order('sort_order').order('name')) as Faculty[]
  },
  async get(id: number): Promise<Faculty | null> {
    return check(await sb.from('faculty').select('*').eq('id', id).maybeSingle()) as Faculty | null
  },
  async create(row: FacultyInput): Promise<Faculty> {
    return check(await sb.from('faculty').insert(row).select().single()) as Faculty
  },
  async update(id: number, row: Partial<FacultyInput>) {
    check(await sb.from('faculty').update(row).eq('id', id))
  },
  async remove(id: number) {
    check(await sb.from('faculty').delete().eq('id', id))
  },
  /** 교수님께 동의 링크 메일을 보냅니다(관리자). */
  async requestConsent(id: number) {
    const { error } = await sb.functions.invoke('send-faculty-consent', { body: { facultyId: id } })
    if (error) {
      let msg = koError(error)
      try {
        const body = await (error as { context?: Response }).context?.json()
        if (body?.error) msg = body.error
      } catch { /* 본문 없음 */ }
      throw new Error(msg)
    }
  },
  /** 교수님이 메일 링크로 여는 화면(로그인 없음) */
  async consentView(token: string): Promise<FacultyConsentView | null> {
    const rows = check(await sb.rpc('faculty_consent_view', { p_token: token })) as FacultyConsentView[]
    return rows[0] ?? null
  },
  async consentRespond(token: string, agree: boolean): Promise<FacultyConsentStatus> {
    return check(await sb.rpc('faculty_consent_respond', { p_token: token, p_agree: agree })) as FacultyConsentStatus
  },
}

export const admin = {
  async members(status?: Member['status']): Promise<Member[]> {
    let q = sb.from('members').select('*').order('created_at', { ascending: false })
    if (status) q = q.eq('status', status)
    return check(await q.limit(1000)) as Member[]
  },
  async setStatus(id: string, status: Member['status'], rosterId?: number | null) {
    check(await sb.rpc('admin_set_status', { p_member: id, p_status: status, p_roster: rosterId ?? null }))
  },
  async setRole(id: string, role: Member['role']) {
    check(await sb.rpc('admin_set_role', { p_member: id, p_role: role }))
  },
  async roster(): Promise<RosterEntry[]> {
    return check(await sb.from('roster').select('*').order('cohort').order('name')) as RosterEntry[]
  },
  async addRoster(rows: { name: string; cohort: number; email: string | null }[]) {
    check(await sb.from('roster').insert(rows))
  },
  /** 명단 줄들의 과정 (석사·박사, 기수) */
  async enrollments(): Promise<Enrollment[]> {
    return check(await sb.from('enrollments').select('*').not('roster_id', 'is', null).order('cohort')) as Enrollment[]
  },
  async addEnrollment(r: RosterEntry, cohort: number, degree: Degree) {
    check(await sb.from('enrollments').insert({ roster_id: r.id, member_id: r.claimed_by, cohort, degree }))
  },
  async setEnrollmentDegree(id: number, degree: Degree) {
    check(await sb.from('enrollments').update({ degree, note: null }).eq('id', id))
  },
  async removeEnrollment(id: number) {
    check(await sb.from('enrollments').delete().eq('id', id))
  },
  async setPreviewHidden(id: number, hidden: boolean) {
    check(await sb.from('roster').update({ preview_hidden: hidden }).eq('id', id))
  },
  /** 명단에서 지웁니다. 자기소개 자료 사진이 저장소에 남지 않게 파일을 먼저 지워요. */
  async removeRoster(id: number) {
    const pf = check(await sb.from('roster_prefill').select('photo_path').eq('roster_id', id)) as { photo_path: string | null }[]
    await storage.remove(pf.flatMap((p) => p.photo_path ?? []))
    check(await sb.rpc('admin_remove_roster', { p_roster: id }))
  },
  /** 탈퇴하면서 명단 정보도 지워 달라고 한 사람 수 */
  async removalRequests(): Promise<number> {
    const { count, error } = await sb.from('roster').select('id', { count: 'exact', head: true })
      .not('removal_requested_at', 'is', null).is('claimed_by', null)
    if (error) throw new Error(koError(error))
    return count ?? 0
  },
  async createInvite(rosterId: number | null, note: string): Promise<string> {
    return check(await sb.rpc('admin_create_invite', { p_roster: rosterId, p_note: note || null })) as string
  },
  async invites(): Promise<Invite[]> {
    return check(await sb.from('invite_codes').select('id, roster_id, note, expires_at, used_by, used_at, created_at')
      .order('created_at', { ascending: false }).limit(100)) as Invite[]
  },
  async reports(): Promise<Report[]> {
    return check(await sb.from('reports').select('*').order('created_at', { ascending: false }).limit(200)) as Report[]
  },
  async handleReport(id: number, hide: boolean) {
    check(await sb.rpc('admin_handle_report', { p_report: id, p_hide: hide }))
  },
  /** 신고로 숨긴 글이나 댓글을 다시 보이게 합니다. */
  async unhide(type: 'post' | 'comment', id: number) {
    check(await sb.rpc('admin_unhide', { p_type: type, p_id: id }))
  },
  async reportTarget(type: 'post' | 'comment', id: number): Promise<{ title?: string; body: string; post_id?: number } | null> {
    if (type === 'post') return check(await sb.from('posts').select('title, body').eq('id', id).maybeSingle())
    return check(await sb.from('comments').select('body, post_id').eq('id', id).maybeSingle())
  },
  async setGroupStatus(id: number, status: Group['status']) {
    check(await sb.rpc('admin_set_group_status', { p_group: id, p_status: status }))
  },
  async groupContents(id: number): Promise<GroupContents> {
    return check(await sb.rpc('admin_group_contents', { p_group: id })) as GroupContents
  },
  /** 닫거나 거절한 소모임을 완전히 지웁니다. 글 지우기처럼 사진 파일을 먼저 지워요. */
  async deleteGroup(id: number) {
    const { paths } = await admin.groupContents(id)
    for (let i = 0; i < paths.length; i += 500) await storage.remove(paths.slice(i, i + 500))
    check(await sb.rpc('admin_delete_group', { p_group: id }))
  },
  async usage(): Promise<Usage> {
    const rows = check(await sb.rpc('admin_usage')) as Usage[]
    return rows[0]
  },
  async logs(): Promise<AdminLog[]> {
    return check(await sb.from('admin_logs').select('*').order('created_at', { ascending: false }).limit(200)) as AdminLog[]
  },
}

// ---------------------------------------------------------------------
// 알림 (푸시 구독과 종류별 설정)
// ---------------------------------------------------------------------
export const notify = {
  async prefs(uid: string): Promise<NotifyPrefs | null> {
    return check(await sb.from('notification_prefs').select('push_types, email_types, push_consent_at').eq('member_id', uid).maybeSingle()) as NotifyPrefs | null
  },
  async setPrefs(uid: string, p: Pick<NotifyPrefs, 'push_types' | 'email_types'>) {
    check(await sb.from('notification_prefs').upsert({ member_id: uid, ...p, updated_at: new Date().toISOString() }))
  },
  async vapidKey(): Promise<string | null> {
    return check(await sb.rpc('vapid_public_key')) as string | null
  },
  async saveSubscription(s: { endpoint: string; p256dh: string; auth: string; device: string }) {
    check(await sb.rpc('save_push_subscription', { p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth, p_device: s.device }))
  },
  async removeSubscription(endpoint: string) {
    check(await sb.rpc('remove_push_subscription', { p_endpoint: endpoint }))
  },
  async devices(): Promise<{ id: number; endpoint: string; device: string | null; created_at: string }[]> {
    return check(await sb.from('push_subscriptions').select('id, endpoint, device, created_at').order('created_at', { ascending: false })) as { id: number; endpoint: string; device: string | null; created_at: string }[]
  },
  async test() {
    check(await sb.rpc('notify_test'))
  },
}

export type { Session }
