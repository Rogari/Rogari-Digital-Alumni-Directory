-- =====================================================================
-- 0003 법적 고지와 동의 기록
-- - 약관·처리방침 동의를 버전과 시각으로 남깁니다 (필수/선택 분리).
-- - 선택 항목(사진, 전화, 직장 등)은 선택 동의가 있을 때만 저장됩니다.
-- - 교수진은 이메일로 본인 동의를 받은 뒤에만 동문에게 보입니다.
-- - 프로필 변경 이력은 1년까지만 보관합니다.
-- 0001, 0002 뒤에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- 사이트(화면) 새 버전을 배포하기 전에 먼저 실행해야 해요.
-- =====================================================================

alter table public.members add column if not exists consent_version text;
alter table public.members add column if not exists optional_consent boolean not null default false;

-- 동의 기록. 새로 동의하거나 바꿀 때마다 한 줄씩 쌓입니다. 탈퇴하면 함께 지워집니다.
create table if not exists public.consent_log (
  id               bigint generated always as identity primary key,
  member_id        uuid not null references public.members (id) on delete cascade,
  version          text not null,
  terms            boolean not null,
  privacy          boolean not null,
  age14            boolean not null,
  optional_profile boolean not null,
  agreed_at        timestamptz not null default now()
);
create index if not exists consent_log_member on public.consent_log (member_id, agreed_at desc);
alter table public.consent_log enable row level security;
drop policy if exists consent_log_read on public.consent_log;
create policy consent_log_read on public.consent_log for select to authenticated
  using (member_id = auth.uid() or public.is_admin());
revoke all on public.consent_log from anon;
revoke insert, update, delete on public.consent_log from authenticated;
grant select on public.consent_log to authenticated;

-- 지금 시행 중인 약관·처리방침 버전. 화면의 src/lib/legal.ts 의 TERMS_VERSION 과 같아야 해요.
create or replace function public.current_terms_version() returns text
language sql immutable as $$ select '2026-12-15'::text $$;

-- 동의 저장. 필수 셋 중 하나라도 빠지면 거절합니다.
-- 선택 동의를 하지 않거나 철회하면 선택 항목을 바로 지웁니다.
create or replace function public.record_consent(
  p_version text, p_terms boolean, p_privacy boolean, p_age14 boolean, p_optional boolean
) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  if p_version is distinct from public.current_terms_version() then
    raise exception '약관이 새로 바뀌었어요. 새로고침한 뒤 다시 동의해 주세요';
  end if;
  if not (coalesce(p_terms, false) and coalesce(p_privacy, false) and coalesce(p_age14, false)) then
    raise exception '필수 항목에 모두 동의해야 이용할 수 있어요';
  end if;
  insert into public.consent_log (member_id, version, terms, privacy, age14, optional_profile)
  values (uid, p_version, true, true, true, coalesce(p_optional, false));
  perform set_config('app.trusted', 'on', true);
  update public.members
     set consent_at = now(), consent_version = p_version, optional_consent = coalesce(p_optional, false)
   where id = uid;
  if not coalesce(p_optional, false) then
    update public.members
       set phone = null, company = null, title = null, fields = '{}', bio = null,
           links = '[]'::jsonb, photo_path = null, mentor = false
     where id = uid;
  end if;
  perform set_config('app.trusted', 'off', true);
end $$;
grant execute on function public.record_consent(text, boolean, boolean, boolean, boolean) to authenticated;

-- 회원이 직접 바꾸면 안 되는 컬럼에 동의 컬럼을 더하고,
-- 선택 동의 없이 선택 항목을 넣지 못하게 막습니다.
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
     or new.consent_at is distinct from old.consent_at
     or new.consent_version is distinct from old.consent_version
     or new.optional_consent is distinct from old.optional_consent
     or (old.status = 'approved' and (new.cohort is distinct from old.cohort or new.name is distinct from old.name))
     or new.id is distinct from old.id then
    raise exception '이 항목은 관리자만 바꿀 수 있어요';
  end if;
  if not new.optional_consent and (
       (new.phone is distinct from old.phone and nullif(new.phone, '') is not null)
    or (new.company is distinct from old.company and nullif(new.company, '') is not null)
    or (new.title is distinct from old.title and nullif(new.title, '') is not null)
    or (new.bio is distinct from old.bio and nullif(new.bio, '') is not null)
    or (new.photo_path is distinct from old.photo_path and new.photo_path is not null)
    or (new.fields is distinct from old.fields and cardinality(new.fields) > 0)
    or (new.links is distinct from old.links and jsonb_array_length(new.links) > 0)
  ) then
    raise exception '사진, 전화, 직장 같은 선택 항목은 선택 동의 후에 넣을 수 있어요';
  end if;
  return new;
end $$;

-- =====================================================================
-- 교수진: 이메일 동의를 받은 뒤에만 동문에게 보입니다.
-- 관리자가 등록 → 서버 함수(send-faculty-consent)가 교수님께 동의 링크 메일 →
-- 교수님이 로그인 없이 링크에서 동의 / 거절 / 나중에 철회.
-- 동의 뒤 관리자가 내용을 고치면 다시 동의를 받아야 보입니다.
-- =====================================================================
-- (이 PR 초안의 '게시 근거' 방식을 이미 실행했다면 정리합니다)
alter table public.faculty drop constraint if exists faculty_photo_needs_consent;
alter table public.faculty drop constraint if exists faculty_consent_basis_chk;
drop trigger if exists faculty_basis on public.faculty;
drop function if exists public.guard_faculty_basis();
alter table public.faculty drop column if exists consent_basis;
alter table public.faculty drop column if exists consent_checked_at;

alter table public.faculty add column if not exists consent_status text not null default 'pending';
alter table public.faculty add column if not exists consent_token_hash text;
alter table public.faculty add column if not exists consent_requested_at timestamptz;
alter table public.faculty add column if not exists consent_expires_at timestamptz;
alter table public.faculty add column if not exists consent_responded_at timestamptz;
alter table public.faculty add column if not exists consent_version text;
alter table public.faculty add column if not exists consent_note text;   -- 관리자 메모
do $$ begin
  alter table public.faculty add constraint faculty_consent_status_chk
    check (consent_status in ('pending', 'requested', 'agreed', 'declined', 'withdrawn'));
exception when duplicate_object then null; end $$;
create unique index if not exists faculty_consent_token on public.faculty (consent_token_hash) where consent_token_hash is not null;

-- 교수진 동의 안내문 버전. 화면 src/lib/legal.ts 의 FACULTY_CONSENT_VERSION 과 같아야 해요.
create or replace function public.current_faculty_consent_version() returns text
language sql immutable as $$ select 'faculty-2026-12-15'::text $$;

-- 동문에게는 동의한 교수님만 보입니다. 관리자는 모두 봅니다.
drop policy if exists faculty_read on public.faculty;
create policy faculty_read on public.faculty for select to authenticated
  using (public.is_admin() or (public.is_approved() and consent_status = 'agreed'));

-- 동의 상태는 서버 함수만 바꿉니다. 내용이 바뀌면 동의를 다시 받습니다.
create or replace function public.guard_faculty_consent() returns trigger
language plpgsql as $$
begin
  if current_setting('app.trusted', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    new.consent_status := 'pending'; new.consent_token_hash := null; new.consent_requested_at := null;
    new.consent_expires_at := null; new.consent_responded_at := null; new.consent_version := null;
    return new;
  end if;
  if new.consent_status is distinct from old.consent_status
     or new.consent_token_hash is distinct from old.consent_token_hash
     or new.consent_requested_at is distinct from old.consent_requested_at
     or new.consent_expires_at is distinct from old.consent_expires_at
     or new.consent_responded_at is distinct from old.consent_responded_at
     or new.consent_version is distinct from old.consent_version then
    raise exception '교수님 동의 상태는 동의 메일로만 바뀌어요';
  end if;
  if (new.name, new.position, new.lab, new.fields, new.bio, new.email, new.homepage, new.photo_path)
     is distinct from (old.name, old.position, old.lab, old.fields, old.bio, old.email, old.homepage, old.photo_path)
     and old.consent_status in ('requested', 'agreed') then
    new.consent_status := 'pending';
    new.consent_token_hash := null;
    new.consent_expires_at := null;
  end if;
  return new;
end $$;
drop trigger if exists faculty_consent_guard on public.faculty;
create trigger faculty_consent_guard before insert or update on public.faculty
  for each row execute function public.guard_faculty_consent();

-- 동의 링크 발급. 서버 함수가 서비스 키로만 부릅니다(관리자도 토큰 원문을 볼 수 없어요).
create or replace function public.issue_faculty_consent(p_faculty bigint, p_admin uuid)
returns table (token text, email text, name text, "position" text, lab text, fields text[], bio text, homepage text, has_photo boolean)
language plpgsql security definer set search_path = public, extensions as $$
declare
  f public.faculty%rowtype;
  t text := encode(gen_random_bytes(24), 'hex');
begin
  if not exists (select 1 from public.members m where m.id = p_admin and m.role = 'admin' and m.status = 'approved') then
    raise exception '관리자만 할 수 있어요';
  end if;
  select * into f from public.faculty where id = p_faculty for update;
  if not found then raise exception '교수님 정보를 찾지 못했어요'; end if;
  if nullif(trim(f.email), '') is null then raise exception '교수님 이메일을 먼저 넣어 주세요'; end if;
  if f.consent_status = 'agreed' then raise exception '이미 동의하셨어요'; end if;
  if f.consent_requested_at > now() - interval '10 minutes' then
    raise exception '방금 보냈어요. 10분 뒤에 다시 보낼 수 있어요';
  end if;
  perform set_config('app.trusted', 'on', true);
  update public.faculty
     set consent_status = 'requested', consent_token_hash = encode(digest(t, 'sha256'), 'hex'),
         consent_requested_at = now(), consent_expires_at = now() + interval '14 days',
         consent_version = public.current_faculty_consent_version()
   where id = p_faculty;
  perform set_config('app.trusted', 'off', true);
  insert into public.admin_logs (actor_id, action, target, detail)
  values (p_admin, 'faculty_consent_request', p_faculty::text, jsonb_build_object('email', f.email));
  return query select t, f.email, f.name, f.position, f.lab, f.fields, f.bio, f.homepage, f.photo_path is not null;
end $$;
revoke execute on function public.issue_faculty_consent(bigint, uuid) from public, anon, authenticated;

-- 교수님이 링크로 여는 화면: 무엇이 게시되는지 미리 보여 줍니다(로그인 없음).
create or replace function public.faculty_consent_view(p_token text)
returns table (name text, "position" text, lab text, fields text[], bio text, email text, homepage text,
               has_photo boolean, status text, expires_at timestamptz, version text)
language sql stable security definer set search_path = public, extensions as $$
  select f.name, f.position, f.lab, f.fields, f.bio, f.email, f.homepage, f.photo_path is not null,
         f.consent_status, f.consent_expires_at, f.consent_version
    from public.faculty f
   where f.consent_token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
     and length(coalesce(p_token, '')) = 48;
$$;
grant execute on function public.faculty_consent_view(text) to anon, authenticated;

-- 동의 / 거절 / 철회. 철회는 기한과 상관없이 언제든 됩니다.
create or replace function public.faculty_consent_respond(p_token text, p_agree boolean)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  f public.faculty%rowtype;
  s text;
begin
  select * into f from public.faculty
   where consent_token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
     and length(coalesce(p_token, '')) = 48
   for update;
  if not found then raise exception '링크가 맞지 않거나 내용이 바뀌어 새 링크가 필요해요. 운영진에게 문의해 주세요'; end if;
  if p_agree then
    if f.consent_status = 'agreed' then return 'agreed'; end if;
    if f.consent_expires_at < now() then
      raise exception '링크 기한(14일)이 지났어요. 운영진에게 새 링크를 요청해 주세요';
    end if;
    s := 'agreed';
  else
    s := case when f.consent_status = 'agreed' then 'withdrawn' else 'declined' end;
  end if;
  perform set_config('app.trusted', 'on', true);
  update public.faculty set consent_status = s, consent_responded_at = now() where id = f.id;
  perform set_config('app.trusted', 'off', true);
  insert into public.admin_logs (actor_id, action, target, detail)
  values (null, 'faculty_consent_' || s, f.id::text, jsonb_build_object('version', f.consent_version));
  return s;
end $$;
grant execute on function public.faculty_consent_respond(text, boolean) to anon, authenticated;

-- 정리 작업: 탈퇴자의 이력은 30일 뒤, 모든 이력은 1년 뒤 지웁니다.
create or replace function public.keepalive() returns text
language plpgsql security definer set search_path = public as $$
begin
  delete from public.member_history h
   where (h.changed_at < now() - interval '30 days'
          and not exists (select 1 from public.members m where m.id = h.member_id))
      or h.changed_at < now() - interval '1 year';
  delete from public.verification_codes where created_at < now() - interval '1 day';
  delete from public.admin_logs where action = 'invite_fail' and created_at < now() - interval '1 day';
  return 'ok';
end $$;
grant execute on function public.keepalive() to anon;
