export type MemberStatus = 'pending' | 'approved' | 'rejected' | 'suspended' | 'withdrawn'
export type Role = 'member' | 'admin'
export type Visibility = 'all' | 'cohort' | 'private'
export type Board = 'notice' | 'free' | 'review' | 'jobs' | 'family'
export type RsvpStatus = 'yes' | 'no' | 'maybe'
export type Degree = 'master' | 'phd'
export const DEGREE_LABEL: Record<Degree, string> = { master: '석사', phd: '박사' }

/** 과정 하나 (석사 2기, 박사 4기 …). 한 사람이 여러 개를 가질 수 있어요 (0009). */
export interface Program { cohort: number; degree: Degree }
export interface Enrollment extends Program { id: number; roster_id: number | null; member_id: string | null; student_id: string | null; note: string | null }

export interface Link { label: string; url: string }

export interface Member {
  id: string
  roster_id: number | null
  name: string
  cohort: number | null
  email: string | null
  phone: string | null
  company: string | null
  title: string | null
  fields: string[]
  bio: string | null
  links: Link[]
  photo_path: string | null
  mentor: boolean
  status: MemberStatus
  role: Role
  verified_via: string | null
  request_note: string | null
  consent_at: string | null
  consent_version: string | null
  optional_consent: boolean
  last_confirmed_at: string | null
  created_at: string
  updated_at: string
}

export interface DirectoryEntry {
  id: string
  name: string
  cohort: number | null
  photo_path: string | null
  fields: string[]
  mentor: boolean
  role: Role
  last_confirmed_at: string | null
  updated_at: string
  company: string | null
  title: string | null
  bio: string | null
  links: Link[] | null
  email: string | null
  phone: string | null
  /** 그 값이 나에게 보일 때만 오는 공개 범위 (0008). 적용 전이면 비어 있어요. */
  company_scope?: Visibility | null
  email_scope?: Visibility | null
  phone_scope?: Visibility | null
  /** 다닌 과정, 기수 순 (0009). 적용 전이면 비어 있어요. */
  programs?: Program[]
  cohorts?: number[]
}

export interface Privacy {
  member_id: string
  email: Visibility
  phone: Visibility
  company: Visibility
  title: Visibility
  bio: Visibility
  links: Visibility
}

export interface MemberHistory {
  id: number
  member_id: string
  changed_by: string | null
  changed_at: string
  old_data: Partial<Member>
  new_data: Partial<Member>
}

export interface PostPhoto { id: number; post_id: number; path: string; thumb_path: string; sort: number }

export interface Post {
  id: number
  board: Board
  group_id: number | null
  /** 기수 방 글이면 그 기수 (0011) */
  cohort: number | null
  author_id: string | null
  title: string
  body: string
  pinned: boolean
  hidden: boolean
  created_at: string
  updated_at: string
  post_photos?: PostPhoto[]
  comment_count?: number
}

export interface Comment {
  id: number
  post_id: number
  author_id: string | null
  body: string
  hidden: boolean
  created_at: string
}

export interface Rsvp { event_id: number; member_id: string; status: RsvpStatus }

export interface CalendarEvent {
  id: number
  title: string
  starts_at: string
  ends_at: string | null
  location: string | null
  description: string | null
  cohort: number | null
  group_id: number | null
  created_by: string | null
  created_at?: string
  event_rsvps?: Rsvp[]
}

export interface GroupInvite { group_id: number; member_id: string; invited_by: string | null; created_at: string }

export interface GroupMember { group_id: number; member_id: string; active: boolean; joined_at?: string }

export interface Group {
  id: number
  name: string
  description: string | null
  leader_id: string | null
  join_policy: 'open' | 'approval'
  status: 'pending' | 'active' | 'rejected' | 'closed'
  created_by: string | null
  created_at: string
  group_members?: GroupMember[]
}

/** 소모임을 지우면 함께 사라지는 것 (0013). paths 는 저장소에서 지울 사진 파일이에요. */
export interface GroupContents { posts: number; comments: number; photos: number; events: number; members: number; paths: string[] }

export interface RosterEntry { id: number; name: string; cohort: number; email: string | null; claimed_by: string | null; claimed_at: string | null; preview_hidden: boolean
  /** 탈퇴한 시각, 명단에서도 지워 달라고 요청한 시각 (0012) */
  withdrawn_at?: string | null; removal_requested_at?: string | null }

/** 가입 전 동문 미리 보기 (이름·기수·사진만) */
export interface RosterPreview { roster_id: number; name: string; cohort: number; photo_path: string | null; programs?: Program[] }

export interface Invite { id: number; roster_id: number | null; note: string | null; expires_at: string; used_by: string | null; used_at: string | null; created_at: string }

export interface Report {
  id: number
  target_type: 'post' | 'comment'
  target_id: number
  reporter_id: string | null
  reason: string
  status: 'open' | 'resolved' | 'dismissed'
  handled_by: string | null
  handled_at: string | null
  created_at: string
}

export interface AdminLog { id: number; actor_id: string | null; action: string; target: string | null; detail: Record<string, unknown>; created_at: string }

export interface Usage { db_bytes: number; storage_bytes: number; member_count: number; pending_count: number; open_reports: number; push_devices: number; emails_today: number }

export interface NotifyPrefs { push_types: string[]; email_types: string[]; push_consent_at: string | null }

export const BOARD_LABEL: Record<Board, string> = {
  notice: '공지', free: '자유', review: '모임 후기', jobs: '협업·구인', family: '경조사',
}

export const FIELD_OPTIONS = ['LLM', '컴퓨터 비전', '추천 시스템', '강화학습', '음성', '헬스케어 AI', 'MLOps', '데이터 엔지니어링', '로보틱스', 'AI 정책·윤리']

export const COHORTS = [1, 2, 3, 4, 5, 6, 7, 8]

/** 교수진 프로필. 로그인하지 않고 관리자가 등록합니다. */
export interface Faculty {
  id: number
  name: string
  position: string | null
  lab: string | null
  fields: string[]
  bio: string | null
  email: string | null
  homepage: string | null
  photo_path: string | null
  sort_order: number
  /** 교수님 이메일 동의 상태. agreed 일 때만 동문에게 보여요. */
  consent_status: FacultyConsentStatus
  consent_requested_at: string | null
  consent_expires_at: string | null
  consent_responded_at: string | null
  consent_version: string | null
  consent_note: string | null
  created_at: string
  updated_at: string
}
export type FacultyConsentStatus = 'pending' | 'requested' | 'agreed' | 'declined' | 'withdrawn'
export type FacultyInput = Omit<Faculty, 'id' | 'created_at' | 'updated_at' | 'consent_status' | 'consent_requested_at' | 'consent_expires_at' | 'consent_responded_at' | 'consent_version'>

export interface FacultyConsentView {
  name: string; position: string | null; lab: string | null; fields: string[]; bio: string | null
  email: string | null; homepage: string | null; has_photo: boolean; status: FacultyConsentStatus; expires_at: string | null; version: string | null
}

export interface ConsentRecord { id: number; version: string; terms: boolean; privacy: boolean; age14: boolean; optional_profile: boolean; agreed_at: string }

export interface ConsentChoice { terms: boolean; privacy: boolean; age14: boolean; optional: boolean }

/** 기수별 자기소개 자료에서 관리자가 정리해 둔 내용 (본인 가입 전엔 관리자만 봄) */
export interface RosterPrefill {
  roster_id: number
  source: string
  student_id: string | null
  program: string | null
  phone: string | null
  company: string | null
  title: string | null
  advisor: string | null
  lab: string | null
  career: string | null
  bio: string | null
  links: Link[]
  photo_path: string | null
  imported_at: string
}
