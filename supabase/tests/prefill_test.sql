-- 자기소개 자료 보관(roster_prefill) 시험 (legal_test.sql 뒤에 이어서 실행)
reset role;
\i ../migrations/0004_roster_prefill.sql
-- 박코드(2기, c)는 명단과 연결됨, 최초대(3기, d)도 연결됨. 명단에 가입 안 한 사람 하나 추가
insert into public.roster (name, cohort, email) values ('미가입', 2, 'nobody@ex.com');
insert into public.roster_prefill (roster_id, source, phone, company, photo_path)
select id, '2기 PPT', '010-0000-000' || id, '회사' || id, 'import/batch/' || id || '.jpg' from public.roster
 where name in ('박코드', '미가입', '최초대');
insert into storage.objects (bucket_id, name) select 'photos', photo_path from public.roster_prefill;
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');  -- 이동문 2기, 다른 사람
select pg_temp.check((select count(*) from public.roster_prefill) = 0, '일반 회원은 보관 표 못 봄');
select pg_temp.check((select count(*) from public.my_prefill()) = 0, '내 자료 없음');
select pg_temp.check((select count(*) from storage.objects where name like 'import/%') = 0, '남의 가져온 사진 못 봄');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');  -- 박코드 본인
select pg_temp.check((select company from public.my_prefill()) like '회사%', '본인은 자기 자료 봄');
select pg_temp.check((select count(*) from public.my_prefill()) = 1, '본인 것 한 줄만');
select pg_temp.check((select count(*) from storage.objects where name like 'import/%') = 1, '본인 사진 한 장만 보임');
update public.roster_prefill set company = 'x';
reset role;
select pg_temp.check((select count(*) from public.roster_prefill where company = 'x') = 0, '본인도 보관 표 직접 수정 불가');
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');  -- 관리자
select pg_temp.check((select count(*) from public.roster_prefill) = 3, '관리자는 모두 봄');
select pg_temp.check((select count(*) from storage.objects where name like 'import/%') = 3, '관리자는 사진 모두 봄');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.discard_my_prefill(true);
select pg_temp.check((select count(*) from public.my_prefill()) = 0, '가져온 뒤 보관 자료 지움');
reset role;
select pg_temp.check((select count(*) from public.roster_prefill) = 2, '다른 사람 자료는 그대로');
select pg_temp.check((select count(*) from public.admin_logs where action = 'prefill_applied') = 1, '기록 남김');
set role anon; select pg_temp.as_user(null);
select pg_temp.expect_error($$select * from public.my_prefill()$$, '로그인 안 하면 호출 불가');
reset role;
\echo PREFILL TESTS PASSED
