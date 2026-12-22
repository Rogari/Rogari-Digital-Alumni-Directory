-- =====================================================================
-- 0012 탈퇴와 정보 삭제 요청 (2026-12-22)
-- - 탈퇴하면 프로필과 계정은 지우고, 명단의 이름·기수·석박사 과정·이메일만 남겨요.
-- - 탈퇴한 사람은 "아직 가입 전인 동문" 미리 보기에 다시 나오지 않아요. 관리자만 명단에서 봐요.
-- - 탈퇴하면서 남는 명단 정보도 지워 달라고 요청할 수 있고, 관리자가 확인하고 지워요.
-- 0011 뒤에, 새 화면을 배포하기 전에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

alter table public.roster add column if not exists withdrawn_at timestamptz;          -- 마지막으로 탈퇴한 시각
alter table public.roster add column if not exists removal_requested_at timestamptz;  -- 명단에서도 지워 달라고 요청한 시각

-- ---------------------------------------------------------------------
-- 탈퇴. p_remove_roster 가 참이면 명단 정보 삭제 요청도 함께 남겨요.
-- (인자 없이 부르는 예전 화면도 그대로 동작해요)
-- ---------------------------------------------------------------------
drop function if exists public.withdraw_self();
create or replace function public.withdraw_self(p_remove_roster boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  rid bigint;
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  update public.roster
     set claimed_by = null, claimed_at = null, preview_hidden = true, withdrawn_at = now(),
         removal_requested_at = case when p_remove_roster then now() end
   where claimed_by = uid
  returning id into rid;
  if rid is not null then
    -- 자기소개 자료 정리본과 학번은 남기지 않아요.
    delete from public.roster_prefill where roster_id = rid;
    update public.enrollments set student_id = null where roster_id = rid and student_id is not null;
  end if;
  insert into public.admin_logs (actor_id, action, target) values (uid, 'withdraw', uid::text);
  if rid is not null and p_remove_roster then
    -- 알림에는 이름을 넣지 않아요. 누구인지는 관리자 화면에서 봐요.
    perform public.enqueue_notification('admin_report', 'admins', '정보 삭제 요청',
      '탈퇴한 동문이 명단에서도 지워 달라고 요청했어요.', '#/admin?tab=roster');
  end if;
  delete from auth.users where id = uid;  -- members 등은 연쇄 삭제
end $$;
revoke execute on function public.withdraw_self(boolean) from public, anon;
grant execute on function public.withdraw_self(boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 관리자: 명단에서 지우기. 과정, 자기소개 자료 정리본, 초대 코드는 연쇄 삭제돼요.
-- 관리 기록에는 번호만 남기고, 초대 코드 기록에 적힌 이름도 지워요.
-- ---------------------------------------------------------------------
create or replace function public.admin_remove_roster(p_roster bigint) returns void
language plpgsql security definer set search_path = public as $$
declare r public.roster%rowtype;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into r from public.roster where id = p_roster for update;
  if not found then raise exception '이미 지워진 명단이에요'; end if;
  if r.claimed_by is not null then raise exception '가입한 동문은 먼저 탈퇴해야 명단에서 지울 수 있어요'; end if;
  delete from public.roster where id = p_roster;
  update public.admin_logs set detail = '{}'::jsonb where action = 'create_invite' and target = p_roster::text;
  perform public.log_admin('remove_roster', p_roster::text,
    jsonb_build_object('requested', r.removal_requested_at is not null));
end $$;
revoke execute on function public.admin_remove_roster(bigint) from public, anon;
grant execute on function public.admin_remove_roster(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 이 파일을 실행하기 전에 탈퇴한 사람도 미리 보기에서 빼요. (변경 이력이 남아 있는 최근 30일 탈퇴만 찾을 수 있어요)
-- ---------------------------------------------------------------------
with gone as (
  select (h.new_data ->> 'roster_id')::bigint as roster_id, max(l.created_at) as at
    from public.admin_logs l
    join public.member_history h on h.member_id::text = l.target
   where l.action = 'withdraw' and h.new_data ->> 'roster_id' is not null
   group by 1
), marked as (
  update public.roster r set withdrawn_at = g.at, preview_hidden = true
    from gone g
   where r.id = g.roster_id and r.claimed_by is null and r.withdrawn_at is null
  returning r.id
), cleared as (
  delete from public.roster_prefill where roster_id in (select id from marked)
)
update public.enrollments set student_id = null
 where roster_id in (select id from marked) and student_id is not null;
