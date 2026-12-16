-- =====================================================================
-- 0009 석사·박사 구분과 한 사람의 여러 기수 (과정 등록)
-- - 한 사람이 석사 2기, 박사 4기처럼 과정을 여러 번 다닐 수 있어요. 과정 하나가 enrollments 한 줄이에요.
-- - 과정은 명단 줄(roster_id)에 붙고, 가입해 승인되면 회원(member_id)에게도 이어져요.
--   명단 없이 승인된 회원은 member_id 만 있는 줄을 가져요.
-- - members.cohort, roster.cohort 는 "처음 들어온 기수"로 남겨요(가장 이른 과정의 기수로 자동 맞춤).
-- - "같은 기수만" 공개, 기수 일정, 기수 알림은 그 사람의 모든 기수를 봐요.
--   예: 김정순님(석사 2기, 박사 4기)은 2기와 4기 동문 모두와 "같은 기수"예요.
-- - 마지막 부분에서 자기소개 자료에서 두 기수에 나온 동문 7명의 두 번째 과정을 넣어요.
-- 0008 뒤에, 새 화면을 배포하기 전에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

do $$ begin
  create type public.degree as enum ('master', 'phd');
exception when duplicate_object then null; end $$;

create table if not exists public.enrollments (
  id          bigint generated always as identity primary key,
  roster_id   bigint references public.roster (id) on delete cascade,
  member_id   uuid references public.members (id) on delete cascade,
  cohort      smallint not null check (cohort between 1 and 99),
  degree      public.degree not null default 'master',
  student_id  text,
  note        text,                        -- 예: '자기소개 자료로 추정, 확인 필요'
  created_at  timestamptz not null default now(),
  check (roster_id is not null or member_id is not null)
);
create unique index if not exists enrollments_roster_uniq on public.enrollments (roster_id, cohort, degree) where roster_id is not null;
create unique index if not exists enrollments_member_uniq on public.enrollments (member_id, cohort, degree) where member_id is not null and roster_id is null;
create index if not exists enrollments_member on public.enrollments (member_id);
create index if not exists enrollments_cohort on public.enrollments (cohort);

alter table public.enrollments enable row level security;
drop policy if exists enrollments_read on public.enrollments;
create policy enrollments_read on public.enrollments for select to authenticated
  using (public.is_admin() or member_id = auth.uid());
drop policy if exists enrollments_admin on public.enrollments;
create policy enrollments_admin on public.enrollments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.enrollments from anon;
grant select, insert, update, delete on public.enrollments to authenticated;

-- ---------------------------------------------------------------------
-- 기수 확인 함수
-- ---------------------------------------------------------------------
create or replace function public.my_cohorts() returns smallint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct e.cohort order by e.cohort), '{}')
    from public.enrollments e where e.member_id = auth.uid();
$$;
grant execute on function public.my_cohorts() to authenticated;

create or replace function public.in_my_cohort(p_cohort smallint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrollments e where e.member_id = auth.uid() and e.cohort = p_cohort);
$$;
grant execute on function public.in_my_cohort(smallint) to authenticated;

-- 나와 같은 기수를 하나라도 다녔는지 (공개 범위 "같은 기수만")
create or replace function public.shares_cohort(p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.enrollments a join public.enrollments b on a.cohort = b.cohort
     where a.member_id = auth.uid() and b.member_id = p_member);
$$;
grant execute on function public.shares_cohort(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 자동 맞춤
-- ---------------------------------------------------------------------
-- 명단 줄을 새로 넣으면 그 기수의 석사 과정 한 줄을 같이 만들어요. (박사면 관리자 화면에서 바꿔요)
create or replace function public.roster_default_enrollment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.enrollments (roster_id, member_id, cohort)
  values (new.id, new.claimed_by, new.cohort)
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists roster_default_enrollment on public.roster;
create trigger roster_default_enrollment after insert on public.roster
  for each row execute function public.roster_default_enrollment();

-- 과정이 바뀌면 "처음 들어온 기수"를 가장 이른 과정으로 맞춰요.
create or replace function public.sync_first_cohort() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rids bigint[] := array_remove(array[case when tg_op <> 'INSERT' then old.roster_id end, case when tg_op <> 'DELETE' then new.roster_id end], null);
  mids uuid[]   := array_remove(array[case when tg_op <> 'INSERT' then old.member_id end, case when tg_op <> 'DELETE' then new.member_id end], null);
  was text := coalesce(current_setting('app.trusted', true), 'off');
begin
  update public.roster r set cohort = x.c
    from (select roster_id, min(cohort) c from public.enrollments where roster_id = any (rids) group by roster_id) x
   where r.id = x.roster_id and r.cohort is distinct from x.c;
  perform set_config('app.trusted', 'on', true);
  update public.members m set cohort = x.c
    from (select member_id, min(cohort) c from public.enrollments where member_id = any (mids) group by member_id) x
   where m.id = x.member_id and m.cohort is distinct from x.c;
  perform set_config('app.trusted', was, true);
  return null;
end $$;
drop trigger if exists enrollments_sync_first_cohort on public.enrollments;
create trigger enrollments_sync_first_cohort after insert or update or delete on public.enrollments
  for each row execute function public.sync_first_cohort();

-- 명단과 연결해 승인할 때 명단의 과정을 회원에게 이어요. 가입 때 적은 과정은 명단 과정으로 바뀌어요.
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
  delete from public.enrollments where member_id = p_member and roster_id is null;
  insert into public.enrollments (roster_id, member_id, cohort)
  select p_roster, p_member, r.cohort
   where not exists (select 1 from public.enrollments where roster_id = p_roster);
  update public.enrollments set member_id = p_member where roster_id = p_roster;
  perform set_config('app.trusted', 'off', true);
end $$;
revoke execute on function public._approve_with_roster(uuid, bigint, text) from public, anon, authenticated;

-- 가입 때 이름, 기수와 함께 석사·박사를 받아요.
drop function if exists public.submit_signup(text, smallint, boolean);
create or replace function public.submit_signup(p_name text, p_cohort smallint, p_consent boolean, p_degree public.degree default 'master')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not p_consent then raise exception '개인정보 수집 동의가 필요해요'; end if;
  if char_length(trim(p_name)) = 0 then raise exception '이름을 입력해 주세요'; end if;
  perform set_config('app.trusted', 'on', true);
  update public.members
     set name = trim(p_name), cohort = p_cohort, consent_at = coalesce(consent_at, now())
   where id = auth.uid() and status in ('pending', 'rejected');
  if found and p_cohort is not null then
    delete from public.enrollments where member_id = auth.uid() and roster_id is null;
    insert into public.enrollments (member_id, cohort, degree) values (auth.uid(), p_cohort, p_degree);
  end if;
  update public.members set consent_at = coalesce(consent_at, now()) where id = auth.uid();
  perform set_config('app.trusted', 'off', true);
end $$;
grant execute on function public.submit_signup(text, smallint, boolean, public.degree) to authenticated;

-- 명단 이메일 코드: 명단 줄의 어느 과정 기수로 적어도 찾아요. (석사 2기·박사 4기면 2나 4 어느 쪽이든)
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
   where (ro.cohort = p_cohort or exists (select 1 from public.enrollments e where e.roster_id = ro.id and e.cohort = p_cohort))
     and replace(ro.name, ' ', '') = replace(trim(p_name), ' ', '')
     and ro.claimed_by is null and ro.email is not null
   limit 1;
  if not found then raise exception '명단에서 찾지 못했어요. 초대 코드나 관리자 승인을 이용해 주세요'; end if;

  c := lpad((floor(random() * 1000000))::int::text, 6, '0');
  insert into public.verification_codes (member_id, roster_id, code_hash, expires_at)
  values (p_member, r.id, encode(digest(c || p_member::text, 'sha256'), 'hex'), now() + interval '10 minutes');
  return query select c, r.email;
end $$;
revoke execute on function public.issue_roster_code(uuid, text, smallint) from public, anon, authenticated;

-- 명단 없이 승인하면 가입 때 적은 기수로 과정을 하나 만들어 둬요(가입 때 적은 과정이 없을 때만).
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
  if p_status = 'approved' then
    insert into public.enrollments (member_id, cohort)
    select m.id, m.cohort from public.members m
     where m.id = p_member and m.cohort is not null
       and not exists (select 1 from public.enrollments e where e.member_id = p_member);
  end if;
  perform public.log_admin('set_status', p_member::text, jsonb_build_object('status', p_status, 'roster', p_roster));
end $$;

-- ---------------------------------------------------------------------
-- 기수 대상 일정·알림: 그 기수를 다닌 모든 사람
-- ---------------------------------------------------------------------
drop policy if exists events_insert on public.events;
create policy events_insert on public.events for insert to authenticated
  with check (
    public.is_approved() and created_by = auth.uid()
    and (
      (group_id is null and public.is_admin())
      or (group_id is not null and public.is_group_leader(group_id))
      or (group_id is null and cohort is not null and public.in_my_cohort(cohort))
    )
  );
drop policy if exists events_update on public.events;
create policy events_update on public.events for update to authenticated
  using (created_by = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_leader(group_id)))
  with check (
    public.is_admin()
    or (group_id is null and created_by = auth.uid() and cohort is not null and public.in_my_cohort(cohort))
    or (group_id is not null and public.is_group_leader(group_id))
  );

create or replace function public.notification_recipients(p_queue bigint)
returns table (member_id uuid, email text, push boolean, mail boolean)
language sql stable security definer set search_path = public as $$
  with q as (select * from public.notification_queue where id = p_queue)
  select m.id,
         nullif(trim(m.email), ''),
         q.kind = 'test' or q.kind = any (coalesce(p.push_types, public.notify_default_push())),
         q.kind <> 'test' and nullif(trim(m.email), '') is not null
           and q.kind = any (coalesce(p.email_types, public.notify_default_email()))
    from q
    join public.members m on true
    left join public.notification_prefs p on p.member_id = m.id
   where m.id is distinct from q.actor_id
     and case
           when q.audience = 'member' then m.id = q.target_id
           when q.audience = 'admins' then m.status = 'approved' and m.role = 'admin'
           when q.audience = 'all' then m.status = 'approved'
           when q.audience like 'cohort:%' then m.status = 'approved' and exists (
             select 1 from public.enrollments e
              where e.member_id = m.id and e.cohort = split_part(q.audience, ':', 2)::smallint)
           when q.audience like 'group:%' then m.status = 'approved' and exists (
             select 1 from public.group_members gm
              where gm.group_id = split_part(q.audience, ':', 2)::bigint and gm.member_id = m.id and gm.active)
           else false
         end;
$$;
revoke execute on function public.notification_recipients(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 명부 보기: "같은 기수"는 모든 과정 기준, 끝에 과정 목록을 붙여요.
-- programs: [{"cohort": 2, "degree": "master"}, {"cohort": 4, "degree": "phd"}] (기수 순)
-- cohorts : {2,4} (기수 탭 거르기용)
-- ---------------------------------------------------------------------
create or replace view public.directory
with (security_barrier = true) as
select
  m.id, m.name, m.cohort, m.photo_path, m.fields, m.mentor, m.role, m.last_confirmed_at, m.updated_at,
  case when m.id = auth.uid() or p.company = 'all' or (p.company = 'cohort' and public.shares_cohort(m.id)) then m.company end as company,
  case when m.id = auth.uid() or p.title   = 'all' or (p.title   = 'cohort' and public.shares_cohort(m.id)) then m.title end as title,
  case when m.id = auth.uid() or p.bio     = 'all' or (p.bio     = 'cohort' and public.shares_cohort(m.id)) then m.bio end as bio,
  case when m.id = auth.uid() or p.links   = 'all' or (p.links   = 'cohort' and public.shares_cohort(m.id)) then m.links end as links,
  case when m.id = auth.uid() or p.email   = 'all' or (p.email   = 'cohort' and public.shares_cohort(m.id)) then m.email end as email,
  case when m.id = auth.uid() or p.phone   = 'all' or (p.phone   = 'cohort' and public.shares_cohort(m.id)) then m.phone end as phone,
  case when m.id = auth.uid() or p.company = 'all' or (p.company = 'cohort' and public.shares_cohort(m.id)) then p.company end as company_scope,
  case when m.id = auth.uid() or p.email   = 'all' or (p.email   = 'cohort' and public.shares_cohort(m.id)) then p.email end as email_scope,
  case when m.id = auth.uid() or p.phone   = 'all' or (p.phone   = 'cohort' and public.shares_cohort(m.id)) then p.phone end as phone_scope,
  coalesce(e.programs, '[]'::jsonb) as programs,
  coalesce(e.cohorts, array[m.cohort]::smallint[]) as cohorts
from public.members m
join public.member_privacy p on p.member_id = m.id
left join lateral (
  select jsonb_agg(jsonb_build_object('cohort', x.cohort, 'degree', x.degree) order by x.cohort, x.degree) as programs,
         array_agg(distinct x.cohort order by x.cohort) as cohorts
    from public.enrollments x where x.member_id = m.id
) e on true
where m.status = 'approved' and public.is_approved();

revoke all on public.directory from anon;
grant select on public.directory to authenticated;

-- 가입 전 미리 보기에도 과정을 붙여요(이름·기수·석박사·사진만).
drop function if exists public.roster_preview();
create or replace function public.roster_preview()
returns table (roster_id bigint, name text, cohort smallint, photo_path text, programs jsonb)
language sql stable security definer set search_path = public as $$
  select r.id, r.name, r.cohort, pf.photo_path,
         coalesce((select jsonb_agg(jsonb_build_object('cohort', e.cohort, 'degree', e.degree) order by e.cohort, e.degree)
                     from public.enrollments e where e.roster_id = r.id), '[]'::jsonb)
    from public.roster r
    left join public.roster_prefill pf on pf.roster_id = r.id
   where public.is_approved()
     and r.claimed_by is null
     and not r.preview_hidden
   order by r.cohort, r.name;
$$;
revoke execute on function public.roster_preview() from public, anon;
grant execute on function public.roster_preview() to authenticated;

-- ---------------------------------------------------------------------
-- 지금 있는 사람들 채우기
-- 박사 판단: 자기소개 자료의 과정에 '박사'가 있거나 학번 5~6번째 자리가 65 (예: 20236573)
-- ---------------------------------------------------------------------
insert into public.enrollments (roster_id, member_id, cohort, degree, student_id)
select r.id, m.id, r.cohort,
       case when pf.program like '%박사%' or pf.student_id ~ '^[0-9]{4}65' then 'phd'::public.degree else 'master' end,
       case when pf.student_id ~ '^20[0-9]{2}6[15]' then pf.student_id end
  from public.roster r
  left join public.roster_prefill pf on pf.roster_id = r.id
  left join public.members m on m.id = r.claimed_by
 where not exists (select 1 from public.enrollments e where e.roster_id = r.id);

insert into public.enrollments (member_id, cohort)
select m.id, m.cohort from public.members m
 where m.cohort is not null and m.roster_id is null and m.status <> 'withdrawn'
   and not exists (select 1 from public.enrollments e where e.member_id = m.id);

-- ---------------------------------------------------------------------
-- 두 기수에 나온 같은 사람: 두 번째 과정 넣기 (명단 줄은 처음 기수 한 줄)
-- 확인됨: 김정순(본인 확인), 이의정(4기 박사 학번 20236573), 정인호(7기 자료에 2026.02 석사, 2026.03 박사과정)
-- 추정: 이한결(6기 자료에 박사과정 언급), 전채욱(7기 자료에 '석사 5기 졸업'),
--       김상율(1기 석사 뒤 6기 자료), 장원호(2기 석사 뒤 5기 자료). 운영진 확인 뒤 note 를 지우세요.
-- ---------------------------------------------------------------------
with extra (name, first_cohort, cohort, degree, student_id, note) as (values
  ('김정순', 2, 4, 'phd', null, null),
  ('이의정', 1, 4, 'phd', '20236573', null),
  ('정인호', 5, 7, 'phd', null, null),
  ('이한결', 2, 6, 'phd', null, '자기소개 자료로 추정, 확인 필요'),
  ('전채욱', 5, 7, 'phd', null, '자기소개 자료로 추정, 확인 필요'),
  ('김상율', 1, 6, 'phd', null, '자기소개 자료로 추정, 확인 필요'),
  ('장원호', 2, 5, 'phd', null, '자기소개 자료로 추정, 확인 필요')
)
insert into public.enrollments (roster_id, member_id, cohort, degree, student_id, note)
select r.id, m.id, x.cohort::smallint, x.degree::public.degree, x.student_id, x.note
  from extra x
  join public.roster r on replace(r.name, ' ', '') = x.name and r.cohort = x.first_cohort
  left join public.members m on m.id = r.claimed_by
on conflict do nothing;

-- 처음 기수 과정의 석사는 이 7명 모두 자료와 맞아요(정인호·전채욱 5기는 석사로 졸업).
