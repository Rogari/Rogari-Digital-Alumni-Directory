-- 탈퇴와 정보 삭제 요청 시험 (cohort_room_test.sql 뒤에 이어서 실행)
reset role;
select pg_temp.as_user(null);
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000e1', 'w1@ex.com', now()), ('00000000-0000-0000-0000-0000000000e2', 'w2@ex.com', now()),
  ('00000000-0000-0000-0000-0000000000e3', 'w3@ex.com', now()), ('00000000-0000-0000-0000-0000000000e4', 'w4@ex.com', now());
insert into public.roster (name, cohort, email) values ('옛탈퇴', 5, 'w1@ex.com'), ('남김', 5, 'w2@ex.com'), ('요청', 5, 'w3@ex.com');
insert into public.roster_prefill (roster_id, source, phone) select id, '시험', '010' from public.roster where name in ('남김', '요청');
update public.enrollments set student_id = '20230001' where roster_id in (select id from public.roster where name in ('남김', '요청'));
set role authenticated;
-- 0012 를 실행하기 전에 탈퇴한 사람
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select public.bootstrap_member();
select public.withdraw_self();
reset role;
\i ../migrations/0012_withdraw.sql
\i ../migrations/0012_withdraw.sql
select pg_temp.check((select withdrawn_at is not null and preview_hidden from public.roster where name = '옛탈퇴'), '예전 탈퇴자도 미리 보기에서 뺌');
select pg_temp.check((select count(*) from public.roster where claimed_by is not null and withdrawn_at is not null) = 0, '가입 중인 사람은 그대로');

-- 요청 없이 탈퇴: 기본 정보만 남음
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e2');
select public.bootstrap_member();
select public.withdraw_self();
reset role;
select pg_temp.check((select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000000e2') = 0
  and (select count(*) from public.members where id = '00000000-0000-0000-0000-0000000000e2') = 0, '탈퇴하면 계정과 프로필 삭제');
select pg_temp.check((select email = 'w2@ex.com' and claimed_by is null and preview_hidden and withdrawn_at is not null and removal_requested_at is null
  from public.roster where name = '남김'), '이름·기수·이메일은 명단에 남음');
select pg_temp.check((select count(*) = 1 and bool_and(e.student_id is null) from public.enrollments e join public.roster r on r.id = e.roster_id where r.name = '남김'), '과정은 남고 학번은 지움');
select pg_temp.check((select count(*) from public.roster_prefill p join public.roster r on r.id = p.roster_id where r.name = '남김') = 0, '자기소개 자료 정리본은 지움');

-- 요청하고 탈퇴
-- (알림 함수는 group_test.sql 이 test_notes 에 적는 흉내로 바꿔 두었어요)
truncate public.test_notes;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e3');
select public.bootstrap_member();
select pg_temp.expect_error($$select public.admin_remove_roster(1)$$, '일반 회원이 명단 삭제');
select public.withdraw_self(true);
reset role;
select pg_temp.check((select removal_requested_at is not null from public.roster where name = '요청'), '삭제 요청 남음');
select pg_temp.check((select count(*) from public.test_notes where test_notes::text like '%admin_report%admins%정보 삭제 요청%') = 1 and (select count(*) from public.test_notes) = 1, '관리자에게 알림 한 번');
create temp table rq as select id from public.roster where name = '요청';
grant select on rq to authenticated;

-- 명단 없이 승인된 회원은 요청할 명단이 없어 알림도 없음
truncate public.test_notes;
insert into public.members (id, name, cohort, status) values ('00000000-0000-0000-0000-0000000000e4', '명단없음', 5, 'approved');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e4');
select pg_temp.check((select count(*) from public.roster_preview() where name in ('옛탈퇴', '남김', '요청')) = 0, '탈퇴한 사람은 가입 전 동문에 안 보임');
select public.withdraw_self(true);
reset role;
select pg_temp.check((select count(*) from public.test_notes) = 0, '명단 없는 회원은 요청 알림 없음');

-- 관리자가 지움
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_create_invite((select id from rq), '5기 요청');
select public.admin_remove_roster((select id from rq));
select pg_temp.expect_error($$select public.admin_remove_roster((select id from rq))$$, '이미 지운 명단');
select pg_temp.expect_error($$select public.admin_remove_roster((select id from public.roster where claimed_by is not null limit 1))$$, '가입한 동문을 명단에서 삭제');
reset role;
select pg_temp.check((select count(*) from public.roster where id = (select id from rq)) = 0
  and (select count(*) from public.enrollments where roster_id = (select id from rq)) = 0
  and (select count(*) from public.invite_codes where roster_id = (select id from rq)) = 0, '명단·과정·초대 코드 삭제');
select pg_temp.check((select count(*) from public.admin_logs where detail::text like '%5기 요청%') = 0, '관리 기록에서 이름 지움');
select pg_temp.check((select detail ->> 'requested' from public.admin_logs where action = 'remove_roster' and target = (select id::text from rq)) = 'true', '삭제 기록 남음');

-- 다시 가입하면 명단과 이어지고, 그 뒤 요청 없이 탈퇴하면 요청 표시도 없음
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000e2', 'w2@ex.com', now());
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e2');
select pg_temp.check((select status from public.bootstrap_member()) = 'approved', '탈퇴 뒤 다시 가입');
reset role;
set role anon; select pg_temp.as_user(null);
select pg_temp.expect_error($$select public.withdraw_self(true)$$, '로그인 안 하고 탈퇴');
reset role;
\echo WITHDRAW TESTS PASSED
