-- 동문 카드 공개 범위 표시 시험 (group_test.sql 뒤에 이어서 실행)
-- 남은 회원: 박코드 2기(전화 '같은 기수만'), 최초대 3기, 신입생 4기
reset role;
\i ../migrations/0008_directory_scope.sql
update public.members set company = '카카오', cohort = 3 where name = '신입생';
update public.member_privacy set company = 'cohort' where member_id = (select id from public.members where name = '신입생');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');  -- 박코드 2기
select pg_temp.check((select phone_scope::text from public.directory where name='박코드') = 'cohort', '본인 범위는 비공개 항목도 보임');
select pg_temp.check((select company_scope from public.directory where name='신입생') is null, '다른 기수에게 같은 기수 항목 범위 숨김');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');  -- 최초대 3기
select pg_temp.check((select phone_scope from public.directory where name='박코드') is null, '숨긴 항목은 범위도 숨김');
select pg_temp.check((select company_scope::text from public.directory where name='박코드') = 'all', '전체 공개 범위 보임');
select pg_temp.check((select company_scope::text from public.directory where name='신입생') = 'cohort', '같은 기수에게 같은 기수 범위 보임');
select pg_temp.check((select company from public.directory where name='신입생') = '카카오', '기존 값 규칙 그대로');
reset role;
select pg_temp.as_user(null);
\echo SCOPE TESTS PASSED
