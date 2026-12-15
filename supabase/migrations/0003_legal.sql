-- =====================================================================
-- 0003 법적 고지와 동의 기록
-- - 약관·처리방침 동의를 버전과 시각으로 남깁니다 (필수/선택 분리).
-- - 선택 항목(사진, 전화, 직장 등)은 선택 동의가 있을 때만 저장됩니다.
-- - 교수진 프로필에 게시 근거(본인 동의 / 공개된 정보)를 남깁니다.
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

-- 교수진: 게시 근거와 메모. 사진은 본인 동의가 있을 때만 올립니다(초상권).
alter table public.faculty add column if not exists consent_basis text;
alter table public.faculty add column if not exists consent_note text;
alter table public.faculty add column if not exists consent_checked_at timestamptz;
do $$ begin
  alter table public.faculty add constraint faculty_consent_basis_chk
    check (consent_basis is null or consent_basis in ('consent', 'public_info'));
exception when duplicate_object then null; end $$;
do $$ begin
  -- 기존 행은 검사하지 않고(NOT VALID), 새로 넣거나 고치는 행부터 지킵니다.
  alter table public.faculty add constraint faculty_photo_needs_consent
    check (photo_path is null or consent_basis = 'consent') not valid;
exception when duplicate_object then null; end $$;

create or replace function public.guard_faculty_basis() returns trigger
language plpgsql as $$
begin
  if new.consent_basis is null then
    raise exception '교수님 정보의 게시 근거(본인 동의 또는 공개된 정보)를 골라 주세요';
  end if;
  if tg_op = 'INSERT' or new.consent_basis is distinct from old.consent_basis then
    new.consent_checked_at := now();
  end if;
  return new;
end $$;
drop trigger if exists faculty_basis on public.faculty;
create trigger faculty_basis before insert or update on public.faculty
  for each row execute function public.guard_faculty_basis();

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
