-- 석사·박사 과정과 여러 기수 시험 (scope_test.sql 뒤에 이어서 실행)
-- 남은 회원: 박코드 2기(전화 '같은 기수만', 명단 연결), 최초대 3기(명단 연결), 신입생 3기(명단 없음, 직장 '같은 기수만')
reset role;
\i ../migrations/0009_enrollments.sql
\i ../migrations/0009_enrollments.sql
select pg_temp.check((select count(*) from public.members m where m.status = 'approved' and m.cohort is not null
  and not exists (select 1 from public.enrollments e where e.member_id = m.id)) = 0, '승인 회원 모두 과정 있음 (두 번 실행해도 한 줄)');
select pg_temp.check((select count(*) from public.enrollments e join public.members m on m.id = e.member_id where m.name = '박코드') = 1, '다시 실행해도 과정이 늘지 않음');
select pg_temp.check((select degree::text from public.enrollments e join public.roster r on r.id = e.roster_id where r.name = '최초대') = 'master', '기본은 석사');
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');  -- 최초대 3기
select pg_temp.check((select phone from public.directory where name='박코드') is null, '다른 기수면 같은 기수 항목 안 보임');
select pg_temp.expect_error($$insert into public.enrollments (member_id, cohort, degree) values (auth.uid(), 2, 'phd')$$, '스스로 과정 추가');
select pg_temp.check((select count(*) from public.enrollments) = 1, '내 과정만 보임');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');  -- 관리자: 박코드에 박사 3기 추가
insert into public.enrollments (roster_id, member_id, cohort, degree)
select roster_id, id, 3, 'phd' from public.members where name = '박코드';
select pg_temp.check((select cohort from public.members where name = '박코드') = 2, '처음 기수는 그대로 2기');
select pg_temp.check((select cohorts from public.directory where name = '박코드') = '{2,3}', '명부에 두 기수');
select pg_temp.check((select programs->1->>'degree' from public.directory where name = '박코드') = 'phd', '명부에 박사 과정');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');  -- 최초대 3기
select pg_temp.check((select phone_scope::text from public.directory where name='박코드') = 'cohort', '두 번째 기수 동문에게 같은 기수 항목 보임');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');  -- 박코드: 3기 일정 등록 가능, 4기는 불가
select pg_temp.check(public.my_cohorts() = '{2,3}', '내 기수 목록');
insert into public.events (title, starts_at, cohort, created_by) values ('3기 모임', now() + interval '1 day', 3, auth.uid());
select pg_temp.check(true, '두 번째 기수 일정 등록');
select pg_temp.expect_error($$insert into public.events (title, starts_at, cohort, created_by) values ('4기 모임', now(), 4, auth.uid())$$, '안 다닌 기수 일정 등록');
select pg_temp.check((select company from public.directory where name='신입생') = '카카오', '3기 박사도 3기 동문의 같은 기수 항목 봄');

reset role;
insert into public.notification_queue (kind, audience, title) values ('test', 'cohort:3', '3기 알림 시험');
select pg_temp.check((select count(*) from public.notification_recipients((select max(id) from public.notification_queue)) r
  join public.members m on m.id = r.member_id where m.name in ('박코드', '최초대')) = 2, '3기 알림이 두 번째 기수 회원에게도 감');

-- 처음 기수 과정을 지우면 처음 기수가 다음 과정으로 바뀜
delete from public.enrollments where cohort = 2 and member_id = (select id from public.members where name = '박코드');
select pg_temp.check((select cohort from public.members where name = '박코드') = 3, '처음 기수 자동 맞춤 (회원)');
select pg_temp.check((select cohort from public.roster where name = '박코드') = 3, '처음 기수 자동 맞춤 (명단)');
insert into public.enrollments (roster_id, member_id, cohort)
select roster_id, id, 2 from public.members where name = '박코드';
select pg_temp.check((select cohort from public.members where name = '박코드') = 2, '되돌림');

-- 새 명단 줄은 석사 과정 하나와 함께. 두 번째 기수 이름으로도 명단 코드 발급
insert into public.roster (name, cohort, email) values ('두과정', 1, 'two@ex.com');
select pg_temp.check((select count(*) from public.enrollments e join public.roster r on r.id = e.roster_id where r.name = '두과정') = 1, '명단 추가 → 과정 한 줄');
insert into public.enrollments (roster_id, cohort, degree) select id, 5, 'phd' from public.roster where name = '두과정';
select pg_temp.check((select email from public.issue_roster_code('00000000-0000-0000-0000-00000000000e', '두과정', 5::smallint)) = 'two@ex.com', '두 번째 기수로 명단 찾기');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select jsonb_array_length(programs) from public.roster_preview() where name = '두과정') = 2, '미리 보기에 과정 두 개');
-- 가입 때 박사를 고르면 그대로 남고, 명단과 연결하면 명단 과정으로 바뀜
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f'); select public.bootstrap_member();
select public.submit_signup('새박사', 6::smallint, true, 'phd');
select pg_temp.check((select degree::text from public.enrollments where member_id = auth.uid()) = 'phd', '가입 때 고른 박사');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_set_status('00000000-0000-0000-0000-00000000000f', 'approved', (select id from public.roster where name = '두과정'));
select pg_temp.check((select array_agg(cohort order by cohort) from public.enrollments where member_id = '00000000-0000-0000-0000-00000000000f') = '{1,5}', '명단 연결 → 명단 과정 이어받음');
select pg_temp.check((select cohort from public.members where id = '00000000-0000-0000-0000-00000000000f') = 1, '처음 기수 1기');
reset role;
select pg_temp.as_user(null);
\echo ENROLLMENT TESTS PASSED
