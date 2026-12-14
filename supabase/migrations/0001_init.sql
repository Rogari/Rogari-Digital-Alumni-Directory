-- =====================================================================
-- 동문 디렉터리 1차 스키마
-- 표준 PostgreSQL 기능만 사용합니다. Supabase 전용인 부분은
-- auth.uid(), auth.users, storage.objects 세 가지뿐입니다.
-- Supabase 대시보드 > SQL Editor 에 이 파일 전체를 붙여 넣고 실행하세요.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 열거형
-- ---------------------------------------------------------------------
create type public.member_status as enum ('pending', 'approved', 'rejected', 'suspended', 'withdrawn');
create type public.member_role as enum ('member', 'admin');
create type public.visibility as enum ('all', 'cohort', 'private');
create type public.board_kind as enum ('notice', 'free', 'review', 'jobs', 'family');
create type public.rsvp_status as enum ('yes', 'no', 'maybe');
create type public.group_status as enum ('pending', 'active', 'rejected', 'closed');
create type public.join_policy as enum ('open', 'approval');
create type public.report_status as enum ('open', 'resolved', 'dismissed');

-- ---------------------------------------------------------------------
-- 기수별 명단 (관리자가 미리 입력)
-- ---------------------------------------------------------------------
create table public.roster (
  id          bigint generated always as identity primary key,
  name        text not null,
  cohort      smallint not null check (cohort between 1 and 99),
  email       text,
  claimed_by  uuid unique,
  claimed_at  timestamptz,
  created_at  timestamptz not null default now()
);
create unique index roster_email_uniq on public.roster (lower(email)) where email is not null;
create index roster_name_cohort on public.roster (cohort, name);

-- ---------------------------------------------------------------------
-- 회원
-- ---------------------------------------------------------------------
create table public.members (
  id                 uuid primary key references auth.users (id) on delete cascade,
  roster_id          bigint unique references public.roster (id) on delete set null,
  name               text not null default '',
  cohort             smallint check (cohort between 1 and 99),
  email              text,
  phone              text,
  company            text,
  title              text,
  fields             text[] not null default '{}',
  bio                text,
  links              jsonb not null default '[]'::jsonb,
  photo_path         text,
  mentor             boolean not null default false,
  status             public.member_status not null default 'pending',
  role               public.member_role not null default 'member',
  verified_via       text,             -- roster_email | email_code | invite | manual
  request_note       text,             -- 명단에 없는 사람이 남기는 메모
  consent_at         timestamptz,      -- 개인정보 수집 동의 시각
  last_confirmed_at  timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index members_status on public.members (status);
create index members_cohort on public.members (cohort);

-- 항목별 공개 범위. 연락처는 기본 비공개입니다.
create table public.member_privacy (
  member_id  uuid primary key references public.members (id) on delete cascade,
  email      public.visibility not null default 'private',
  phone      public.visibility not null default 'private',
  company    public.visibility not null default 'all',
  title      public.visibility not null default 'all',
  bio        public.visibility not null default 'all',
  links      public.visibility not null default 'all',
  updated_at timestamptz not null default now()
);

-- 프로필 변경 이력. 회원이 지워져도 이력은 30일간 남기도록 FK를 걸지 않습니다.
create table public.member_history (
  id          bigint generated always as identity primary key,
  member_id   uuid not null,
  changed_by  uuid,
  changed_at  timestamptz not null default now(),
  old_data    jsonb not null,
  new_data    jsonb not null
);
create index member_history_member on public.member_history (member_id, changed_at desc);

-- 이메일 인증 코드 (명단 이메일로 발송). 코드는 해시만 저장합니다.
create table public.verification_codes (
  id          bigint generated always as identity primary key,
  member_id   uuid not null references public.members (id) on delete cascade,
  roster_id   bigint not null references public.roster (id) on delete cascade,
  code_hash   text not null,
  attempts    smallint not null default 0,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index verification_codes_member on public.verification_codes (member_id, created_at desc);

-- 1회용 초대 코드 (관리자가 카카오톡으로 전달, 7일 만료)
create table public.invite_codes (
  id          bigint generated always as identity primary key,
  roster_id   bigint references public.roster (id) on delete cascade,
  code_hash   text not null unique,
  note        text,
  created_by  uuid references public.members (id) on delete set null,
  expires_at  timestamptz not null default now() + interval '7 days',
  used_by     uuid references public.members (id) on delete set null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 커뮤니티: 소모임, 게시판, 일정
-- ---------------------------------------------------------------------
create table public.groups (
  id           bigint generated always as identity primary key,
  name         text not null,
  description  text,
  leader_id    uuid references public.members (id) on delete set null,
  join_policy  public.join_policy not null default 'open',
  status       public.group_status not null default 'pending',
  created_by   uuid references public.members (id) on delete set null,
  created_at   timestamptz not null default now()
);

create table public.group_members (
  group_id   bigint not null references public.groups (id) on delete cascade,
  member_id  uuid not null references public.members (id) on delete cascade,
  active     boolean not null default true,  -- false = 모임장 승인 대기
  joined_at  timestamptz not null default now(),
  primary key (group_id, member_id)
);
create index group_members_member on public.group_members (member_id);

create table public.posts (
  id          bigint generated always as identity primary key,
  board       public.board_kind not null default 'free',
  group_id    bigint references public.groups (id) on delete cascade,
  author_id   uuid references public.members (id) on delete set null,
  title       text not null check (char_length(title) between 1 and 200),
  body        text not null default '' check (char_length(body) <= 20000),
  pinned      boolean not null default false,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index posts_board on public.posts (board, group_id, pinned desc, created_at desc);

create table public.post_photos (
  id          bigint generated always as identity primary key,
  post_id     bigint not null references public.posts (id) on delete cascade,
  path        text not null,
  thumb_path  text not null,
  sort        smallint not null default 0
);
create index post_photos_post on public.post_photos (post_id, sort);

create table public.comments (
  id          bigint generated always as identity primary key,
  post_id     bigint not null references public.posts (id) on delete cascade,
  author_id   uuid references public.members (id) on delete set null,
  body        text not null check (char_length(body) between 1 and 2000),
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index comments_post on public.comments (post_id, created_at);

create table public.events (
  id           bigint generated always as identity primary key,
  title        text not null check (char_length(title) between 1 and 200),
  starts_at    timestamptz not null,
  ends_at      timestamptz,
  location     text,
  description  text,
  cohort       smallint,                                       -- 특정 기수 대상이면 기수
  group_id     bigint references public.groups (id) on delete cascade, -- 소모임 일정이면 소모임
  created_by   uuid references public.members (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index events_starts on public.events (starts_at);

create table public.event_rsvps (
  event_id    bigint not null references public.events (id) on delete cascade,
  member_id   uuid not null references public.members (id) on delete cascade,
  status      public.rsvp_status not null,
  updated_at  timestamptz not null default now(),
  primary key (event_id, member_id)
);

-- ---------------------------------------------------------------------
-- 운영: 신고, 관리 기록
-- ---------------------------------------------------------------------
create table public.reports (
  id           bigint generated always as identity primary key,
  target_type  text not null check (target_type in ('post', 'comment')),
  target_id    bigint not null,
  reporter_id  uuid references public.members (id) on delete set null,
  reason       text not null check (char_length(reason) between 1 and 500),
  status       public.report_status not null default 'open',
  handled_by   uuid references public.members (id) on delete set null,
  handled_at   timestamptz,
  created_at   timestamptz not null default now()
);

create table public.admin_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  target      text,
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index admin_logs_created on public.admin_logs (created_at desc);

-- =====================================================================
-- 도우미 함수
-- =====================================================================
create or replace function public.my_status() returns public.member_status
language sql stable security definer set search_path = public as $$
  select status from public.members where id = auth.uid();
$$;

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'approved');
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'approved' and role = 'admin');
$$;

create or replace function public.my_cohort() returns smallint
language sql stable security definer set search_path = public as $$
  select cohort from public.members where id = auth.uid();
$$;

create or replace function public.is_group_member(gid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = gid and member_id = auth.uid() and active);
$$;

create or replace function public.is_group_leader(gid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.groups where id = gid and leader_id = auth.uid());
$$;

create or replace function public.log_admin(p_action text, p_target text, p_detail jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.admin_logs (actor_id, action, target, detail) values (auth.uid(), p_action, p_target, p_detail);
$$;
revoke execute on function public.log_admin(text, text, jsonb) from public, anon, authenticated;

-- =====================================================================
-- 트리거: 수정 시각, 변경 이력, 보호 컬럼
-- =====================================================================
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger members_touch before update on public.members
  for each row execute function public.touch_updated_at();
create trigger posts_touch before update on public.posts
  for each row execute function public.touch_updated_at();

-- 회원이 직접 바꾸면 안 되는 컬럼(상태, 역할, 명단 연결, 기수, 이름)은
-- 관리자이거나 서버 함수 안에서만 바뀌게 막습니다.
create or replace function public.guard_member_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.trusted', true) = 'on' or public.is_admin() or auth.uid() is null then
    return new;
  end if;
  if new.status is distinct from old.status
     or new.role is distinct from old.role
     or new.roster_id is distinct from old.roster_id
     or new.verified_via is distinct from old.verified_via
     or (old.status = 'approved' and (new.cohort is distinct from old.cohort or new.name is distinct from old.name))
     or new.id is distinct from old.id then
    raise exception '이 항목은 관리자만 바꿀 수 있어요';
  end if;
  return new;
end $$;

create trigger members_guard before update on public.members
  for each row execute function public.guard_member_columns();

-- 프로필이 바뀔 때마다 이전 내용을 이력에 남깁니다.
create or replace function public.record_member_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := to_jsonb(old) - 'updated_at' - 'created_at';
  n jsonb := to_jsonb(new) - 'updated_at' - 'created_at';
begin
  if o is distinct from n then
    insert into public.member_history (member_id, changed_by, old_data, new_data)
    values (old.id, auth.uid(), o, n);
  end if;
  return new;
end $$;

create trigger members_history after update on public.members
  for each row execute function public.record_member_history();

create or replace function public.create_privacy_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.member_privacy (member_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger members_privacy_row after insert on public.members
  for each row execute function public.create_privacy_row();

-- 게시글 작성자가 공지/고정을 직접 켜지 못하게 막습니다.
create or replace function public.guard_post_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.board = 'notice' and new.group_id is null then
      raise exception '공지는 관리자만 쓸 수 있어요';
    end if;
    if new.pinned and not (new.group_id is not null and public.is_group_leader(new.group_id)) then
      new.pinned := false;
    end if;
    new.hidden := false;
    new.author_id := auth.uid();
  else
    if new.author_id is not null then new.author_id := old.author_id; end if;
    new.hidden := old.hidden;
    if new.pinned is distinct from old.pinned and not (old.group_id is not null and public.is_group_leader(old.group_id)) then
      new.pinned := old.pinned;
    end if;
    if new.board = 'notice' and old.board <> 'notice' and new.group_id is null then
      raise exception '공지는 관리자만 쓸 수 있어요';
    end if;
  end if;
  return new;
end $$;

create trigger posts_guard before insert or update on public.posts
  for each row execute function public.guard_post_columns();

-- 소모임 상태(개설 승인)는 관리자만 바꿉니다. 모임장 넘기기는 모임장이 할 수 있습니다.
create or replace function public.guard_group_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.created_by := auth.uid();
    new.leader_id := auth.uid();
  else
    new.status := old.status;
    if new.created_by is not null then new.created_by := old.created_by; end if;
    if new.leader_id is distinct from old.leader_id and new.leader_id is not null
       and not exists (select 1 from public.group_members gm
                        where gm.group_id = old.id and gm.member_id = new.leader_id and gm.active) then
      raise exception '모임장은 소모임 멤버에게만 넘길 수 있어요';
    end if;
  end if;
  return new;
end $$;

create trigger groups_guard before insert or update on public.groups
  for each row execute function public.guard_group_columns();

-- =====================================================================
-- 가입과 본인 확인
-- =====================================================================

-- 로그인 직후 호출합니다. 회원 행이 없으면 만들고,
-- 로그인한 이메일이 확인된 이메일이고 명단에 있으면 바로 승인합니다.
create or replace function public.bootstrap_member() returns public.members
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  u   auth.users%rowtype;
  m   public.members%rowtype;
  r   public.roster%rowtype;
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  select * into u from auth.users where id = uid;

  insert into public.members (id, email, name)
  values (uid, u.email, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;

  select * into m from public.members where id = uid;

  if m.status = 'pending' and m.roster_id is null and u.email is not null and u.email_confirmed_at is not null then
    select * into r from public.roster
      where lower(email) = lower(u.email) and claimed_by is null
      limit 1;
    if found then
      perform public._approve_with_roster(uid, r.id, 'roster_email');
      select * into m from public.members where id = uid;
    end if;
  end if;

  return m;
end $$;

-- 내부용: 명단 항목을 회원에게 연결하고 승인합니다.
create or replace function public._approve_with_roster(p_member uuid, p_roster bigint, p_via text)
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.roster%rowtype;
begin
  select * into r from public.roster where id = p_roster for update;
  if r.claimed_by is not null and r.claimed_by <> p_member then
    raise exception '이미 다른 계정과 연결된 명단이에요. 관리자에게 문의해 주세요';
  end if;
  update public.roster set claimed_by = p_member, claimed_at = now() where id = p_roster;
  perform set_config('app.trusted', 'on', true);
  update public.members
     set roster_id = p_roster,
         name = r.name,
         cohort = r.cohort,
         email = coalesce(email, r.email),
         status = 'approved',
         verified_via = p_via
   where id = p_member;
  perform set_config('app.trusted', 'off', true);
end $$;
revoke execute on function public._approve_with_roster(uuid, bigint, text) from public, anon, authenticated;

-- 가입 동의와 이름, 기수 입력 (승인 전 단계)
create or replace function public.submit_signup(p_name text, p_cohort smallint, p_consent boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not p_consent then raise exception '개인정보 수집 동의가 필요해요'; end if;
  if char_length(trim(p_name)) = 0 then raise exception '이름을 입력해 주세요'; end if;
  perform set_config('app.trusted', 'on', true);
  update public.members
     set name = trim(p_name), cohort = p_cohort, consent_at = coalesce(consent_at, now())
   where id = auth.uid() and status in ('pending', 'rejected');
  update public.members set consent_at = coalesce(consent_at, now()) where id = auth.uid();
  perform set_config('app.trusted', 'off', true);
end $$;

-- 명단 이메일 인증 코드 발급. Edge Function(send-roster-code)이 서비스 키로만 호출합니다.
-- 코드 원문을 돌려주면 함수가 메일로 보내고, DB에는 해시만 남습니다.
create or replace function public.issue_roster_code(p_member uuid, p_name text, p_cohort smallint)
returns table (code text, email text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  r public.roster%rowtype;
  c text;
  recent int;
begin
  select count(*) into recent from public.verification_codes vc
   where vc.member_id = p_member and vc.created_at > now() - interval '1 hour';
  if recent >= 5 then raise exception '코드를 너무 많이 요청했어요. 1시간 뒤에 다시 시도해 주세요'; end if;

  select * into r from public.roster ro
   where ro.cohort = p_cohort and replace(ro.name, ' ', '') = replace(trim(p_name), ' ', '')
     and ro.claimed_by is null and ro.email is not null
   limit 1;
  if not found then raise exception '명단에서 찾지 못했어요. 초대 코드나 관리자 승인을 이용해 주세요'; end if;

  c := lpad((floor(random() * 1000000))::int::text, 6, '0');
  insert into public.verification_codes (member_id, roster_id, code_hash, expires_at)
  values (p_member, r.id, encode(digest(c || p_member::text, 'sha256'), 'hex'), now() + interval '10 minutes');
  return query select c, r.email;
end $$;
revoke execute on function public.issue_roster_code(uuid, text, smallint) from public, anon, authenticated;

create or replace function public.verify_roster_code(p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  v public.verification_codes%rowtype;
  uid uuid := auth.uid();
begin
  select * into v from public.verification_codes
   where member_id = uid and used_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if not found then raise exception '유효한 코드가 없어요. 코드를 다시 받아 주세요'; end if;
  if v.attempts >= 5 then raise exception '시도 횟수를 넘었어요. 코드를 다시 받아 주세요'; end if;

  if v.code_hash <> encode(digest(trim(p_code) || uid::text, 'sha256'), 'hex') then
    update public.verification_codes set attempts = attempts + 1 where id = v.id;
    return false;
  end if;

  update public.verification_codes set used_at = now() where id = v.id;
  perform public._approve_with_roster(uid, v.roster_id, 'email_code');
  return true;
end $$;

-- 초대 코드 사용
create or replace function public.redeem_invite(p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  i public.invite_codes%rowtype;
  uid uuid := auth.uid();
  recent int;
begin
  select count(*) into recent from public.admin_logs
   where actor_id = uid and action = 'invite_fail' and created_at > now() - interval '1 hour';
  if recent >= 10 then raise exception '시도 횟수를 넘었어요. 1시간 뒤에 다시 시도해 주세요'; end if;

  select * into i from public.invite_codes
   where code_hash = encode(digest(upper(replace(trim(p_code), '-', '')), 'sha256'), 'hex')
   for update;
  if not found or i.used_at is not null or i.expires_at < now() then
    insert into public.admin_logs (actor_id, action, target) values (uid, 'invite_fail', null);
    return false;
  end if;

  update public.invite_codes set used_by = uid, used_at = now() where id = i.id;
  if i.roster_id is not null then
    perform public._approve_with_roster(uid, i.roster_id, 'invite');
  else
    perform set_config('app.trusted', 'on', true);
    update public.members set status = 'approved', verified_via = 'invite' where id = uid;
    perform set_config('app.trusted', 'off', true);
  end if;
  return true;
end $$;

-- 명단에 없는 사람: 관리자 승인 요청 메모
create or replace function public.request_manual_approval(p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.trusted', 'on', true);
  update public.members set request_note = left(p_note, 500), status = 'pending'
   where id = auth.uid() and status in ('pending', 'rejected');
  perform set_config('app.trusted', 'off', true);
end $$;

-- 탈퇴: 본인 정보와 계정을 지웁니다. 이력은 30일 뒤 정리됩니다.
create or replace function public.withdraw_self() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  update public.roster set claimed_by = null, claimed_at = null where claimed_by = uid;
  insert into public.admin_logs (actor_id, action, target) values (uid, 'withdraw', uid::text);
  delete from auth.users where id = uid;  -- members 등은 연쇄 삭제
end $$;

-- =====================================================================
-- 관리자 함수
-- =====================================================================
create or replace function public.admin_set_status(p_member uuid, p_status public.member_status, p_roster bigint default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_member = auth.uid() and p_status <> 'approved' then raise exception '자기 자신의 상태는 바꿀 수 없어요'; end if;
  if p_roster is not null then
    perform public._approve_with_roster(p_member, p_roster, 'manual');
  end if;
  update public.members
     set status = p_status,
         verified_via = case when p_status = 'approved' and verified_via is null then 'manual' else verified_via end
   where id = p_member;
  perform public.log_admin('set_status', p_member::text, jsonb_build_object('status', p_status, 'roster', p_roster));
end $$;

create or replace function public.admin_set_role(p_member uuid, p_role public.member_role)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_member = auth.uid() and p_role <> 'admin'
     and (select count(*) from public.members where role = 'admin' and status = 'approved') <= 1 then
    raise exception '마지막 관리자는 역할을 내려놓을 수 없어요';
  end if;
  update public.members set role = p_role where id = p_member;
  perform public.log_admin('set_role', p_member::text, jsonb_build_object('role', p_role));
end $$;

-- 초대 코드 만들기. 원문은 이때 한 번만 보여 줍니다.
create or replace function public.admin_create_invite(p_roster bigint default null, p_note text default null)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  raw text := '';
  b bytea := gen_random_bytes(8);
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  for k in 0..7 loop
    raw := raw || substr(alphabet, (get_byte(b, k) % 32) + 1, 1);
  end loop;
  insert into public.invite_codes (roster_id, code_hash, note, created_by)
  values (p_roster, encode(digest(raw, 'sha256'), 'hex'), p_note, auth.uid());
  perform public.log_admin('create_invite', coalesce(p_roster::text, '-'), jsonb_build_object('note', p_note));
  return substr(raw, 1, 4) || '-' || substr(raw, 5, 4);
end $$;

create or replace function public.admin_handle_report(p_report bigint, p_hide boolean)
returns void language plpgsql security definer set search_path = public as $$
declare rp public.reports%rowtype;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into rp from public.reports where id = p_report;
  if p_hide then
    if rp.target_type = 'post' then
      update public.posts set hidden = true where id = rp.target_id;
    else
      update public.comments set hidden = true where id = rp.target_id;
    end if;
  end if;
  update public.reports
     set status = case when p_hide then 'resolved'::public.report_status else 'dismissed'::public.report_status end,
         handled_by = auth.uid(), handled_at = now()
   where target_type = rp.target_type and target_id = rp.target_id and status = 'open';
  perform public.log_admin(case when p_hide then 'hide_content' else 'dismiss_report' end,
                           rp.target_type || ':' || rp.target_id, '{}'::jsonb);
end $$;

create or replace function public.admin_set_group_status(p_group bigint, p_status public.group_status)
returns void language plpgsql security definer set search_path = public as $$
declare g public.groups%rowtype;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  update public.groups set status = p_status where id = p_group returning * into g;
  if p_status = 'active' and g.leader_id is not null then
    insert into public.group_members (group_id, member_id, active) values (g.id, g.leader_id, true)
    on conflict (group_id, member_id) do update set active = true;
  end if;
  perform public.log_admin('set_group_status', p_group::text, jsonb_build_object('status', p_status));
end $$;

-- 무료 플랜 사용량 (DB 500MB, 사진 1GB 기준)
create or replace function public.admin_usage()
returns table (db_bytes bigint, storage_bytes bigint, member_count bigint, pending_count bigint, open_reports bigint)
language plpgsql security definer set search_path = public, storage as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  return query select
    pg_database_size(current_database())::bigint,
    coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o where o.bucket_id = 'photos'), 0)::bigint,
    (select count(*) from public.members where status = 'approved'),
    (select count(*) from public.members where status = 'pending'),
    (select count(*) from public.reports where status = 'open');
end $$;

-- 자동 깨우기 겸 정리 작업. GitHub Actions가 3일마다 호출합니다.
-- 탈퇴자의 이력은 30일 뒤, 오래된 인증 코드는 하루 뒤 지웁니다.
create or replace function public.keepalive() returns text
language plpgsql security definer set search_path = public as $$
begin
  delete from public.member_history h
   where h.changed_at < now() - interval '30 days'
     and not exists (select 1 from public.members m where m.id = h.member_id);
  delete from public.verification_codes where created_at < now() - interval '1 day';
  delete from public.admin_logs where action = 'invite_fail' and created_at < now() - interval '1 day';
  return 'ok';
end $$;
grant execute on function public.keepalive() to anon;

-- =====================================================================
-- 명부 보기: 공개 범위를 적용한 뷰
-- 승인된 회원만 행을 볼 수 있고, 항목마다 공개 범위가 적용됩니다.
-- (뷰는 소유자 권한으로 실행되므로 members 의 RLS 대신 아래 조건이 지킵니다.)
-- =====================================================================
create or replace view public.directory
with (security_barrier = true) as
select
  m.id, m.name, m.cohort, m.photo_path, m.fields, m.mentor, m.role, m.last_confirmed_at, m.updated_at,
  case when m.id = auth.uid() or p.company = 'all' or (p.company = 'cohort' and m.cohort = public.my_cohort()) then m.company end as company,
  case when m.id = auth.uid() or p.title   = 'all' or (p.title   = 'cohort' and m.cohort = public.my_cohort()) then m.title end as title,
  case when m.id = auth.uid() or p.bio     = 'all' or (p.bio     = 'cohort' and m.cohort = public.my_cohort()) then m.bio end as bio,
  case when m.id = auth.uid() or p.links   = 'all' or (p.links   = 'cohort' and m.cohort = public.my_cohort()) then m.links end as links,
  case when m.id = auth.uid() or p.email   = 'all' or (p.email   = 'cohort' and m.cohort = public.my_cohort()) then m.email end as email,
  case when m.id = auth.uid() or p.phone   = 'all' or (p.phone   = 'cohort' and m.cohort = public.my_cohort()) then m.phone end as phone
from public.members m
join public.member_privacy p on p.member_id = m.id
where m.status = 'approved' and public.is_approved();

revoke all on public.directory from anon;
grant select on public.directory to authenticated;

-- =====================================================================
-- 행 단위 보안 (RLS)
-- =====================================================================
alter table public.roster             enable row level security;
alter table public.members            enable row level security;
alter table public.member_privacy     enable row level security;
alter table public.member_history     enable row level security;
alter table public.verification_codes enable row level security;
alter table public.invite_codes       enable row level security;
alter table public.groups             enable row level security;
alter table public.group_members      enable row level security;
alter table public.posts              enable row level security;
alter table public.post_photos        enable row level security;
alter table public.comments           enable row level security;
alter table public.events             enable row level security;
alter table public.event_rsvps        enable row level security;
alter table public.reports            enable row level security;
alter table public.admin_logs         enable row level security;

-- 명단: 관리자만
create policy roster_admin on public.roster for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 회원 원본 표: 본인과 관리자만 (다른 동문은 directory 뷰로 봅니다)
create policy members_self_read on public.members for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy members_self_update on public.members for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

create policy privacy_self on public.member_privacy for all to authenticated
  using (member_id = auth.uid() or public.is_admin())
  with check (member_id = auth.uid() or public.is_admin());

create policy history_self on public.member_history for select to authenticated
  using (member_id = auth.uid() or public.is_admin());

create policy invites_admin on public.invite_codes for select to authenticated
  using (public.is_admin());
-- verification_codes: 정책 없음 = 클라이언트 접근 불가 (함수로만)

-- 소모임
create policy groups_read on public.groups for select to authenticated
  using (public.is_approved() and (status = 'active' or created_by = auth.uid() or public.is_admin()));
create policy groups_insert on public.groups for insert to authenticated
  with check (public.is_approved() and created_by = auth.uid() and leader_id = auth.uid() and status = 'pending');
create policy groups_update on public.groups for update to authenticated
  using (public.is_admin() or leader_id = auth.uid())
  with check (public.is_admin() or leader_id is not null);

create policy gm_read on public.group_members for select to authenticated
  using (public.is_approved());
create policy gm_join on public.group_members for insert to authenticated
  with check (
    public.is_approved() and member_id = auth.uid()
    and exists (select 1 from public.groups g where g.id = group_id and g.status = 'active'
                and (g.join_policy = 'open' or active = false))
  );
create policy gm_leader_update on public.group_members for update to authenticated
  using (public.is_group_leader(group_id) or public.is_admin());
create policy gm_leave on public.group_members for delete to authenticated
  using (member_id = auth.uid() or public.is_group_leader(group_id) or public.is_admin());

-- 게시판: 전체 글은 승인 회원 모두, 소모임 글은 그 소모임 멤버만
create policy posts_read on public.posts for select to authenticated
  using (
    public.is_approved()
    and (not hidden or author_id = auth.uid() or public.is_admin())
    and (group_id is null or public.is_group_member(group_id) or public.is_admin())
  );
create policy posts_insert on public.posts for insert to authenticated
  with check (
    public.is_approved() and author_id = auth.uid()
    and (group_id is null or public.is_group_member(group_id))
  );
create policy posts_update on public.posts for update to authenticated
  using (author_id = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_leader(group_id)));
create policy posts_delete on public.posts for delete to authenticated
  using (author_id = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_leader(group_id)));

create policy photos_read on public.post_photos for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy photos_write on public.post_photos for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));
create policy photos_delete on public.post_photos for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and (p.author_id = auth.uid() or public.is_admin())));

create policy comments_read on public.comments for select to authenticated
  using (
    exists (select 1 from public.posts p where p.id = post_id)
    and (not hidden or author_id = auth.uid() or public.is_admin())
  );
create policy comments_insert on public.comments for insert to authenticated
  with check (public.is_approved() and author_id = auth.uid() and hidden = false
              and exists (select 1 from public.posts p where p.id = post_id));
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- 일정: 전체/기수/소모임 대상
create policy events_read on public.events for select to authenticated
  using (
    public.is_approved()
    and (group_id is null or public.is_group_member(group_id) or public.is_admin())
  );
create policy events_insert on public.events for insert to authenticated
  with check (
    public.is_approved() and created_by = auth.uid()
    and (
      (group_id is null and public.is_admin())
      or (group_id is not null and public.is_group_leader(group_id))
      or (group_id is null and cohort is not null and cohort = public.my_cohort())
    )
  );
create policy events_update on public.events for update to authenticated
  using (created_by = auth.uid() or public.is_admin());
create policy events_delete on public.events for delete to authenticated
  using (created_by = auth.uid() or public.is_admin());

create policy rsvps_read on public.event_rsvps for select to authenticated
  using (public.is_approved() and exists (select 1 from public.events e where e.id = event_id));
create policy rsvps_write on public.event_rsvps for insert to authenticated
  with check (member_id = auth.uid() and public.is_approved() and exists (select 1 from public.events e where e.id = event_id));
create policy rsvps_update on public.event_rsvps for update to authenticated
  using (member_id = auth.uid()) with check (member_id = auth.uid());
create policy rsvps_delete on public.event_rsvps for delete to authenticated
  using (member_id = auth.uid());

-- 신고: 누구나 넣고, 관리자만 봅니다
create policy reports_insert on public.reports for insert to authenticated
  with check (public.is_approved() and reporter_id = auth.uid() and status = 'open');
create policy reports_admin on public.reports for select to authenticated
  using (public.is_admin());

create policy logs_admin on public.admin_logs for select to authenticated
  using (public.is_admin() and action <> 'invite_fail');

-- 익명 사용자에게는 아무 표도 열지 않습니다.
revoke all on all tables in schema public from anon;

-- =====================================================================
-- 사진 저장소: 비공개 버킷, 1MB 제한, 이미지 전용
-- 경로 규칙: profiles/<회원ID>/<파일>, posts/<회원ID>/<파일>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 1048576,
  allowed_mime_types = array['image/jpeg', 'image/webp'];

create policy photos_obj_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (public.is_approved() or (storage.foldername(name))[2] = auth.uid()::text));

create policy photos_obj_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(name))[2] = auth.uid()::text
    and (
      (storage.foldername(name))[1] = 'profiles'
      or ((storage.foldername(name))[1] = 'posts' and public.is_approved())
    )
  );

create policy photos_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[2] = auth.uid()::text or public.is_admin()));
