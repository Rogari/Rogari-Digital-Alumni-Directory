-- 가입 전 동문 미리 보기 시험 (prefill_test.sql 뒤에 이어서 실행)
reset role;
\i ../migrations/0007_roster_preview.sql
-- prefill_test 의 '미가입'(2기, 사진 있음)에 더해 다른 기수 미가입자와 사진 없는 같은 기수 미가입자를 둡니다.
insert into public.roster (name, cohort) values ('다른기수', 9), ('사진없음', 2);
insert into public.roster_prefill (roster_id, source, phone, photo_path)
select id, '9기 PPT', '010-9', 'import/batch/' || id || '.jpg' from public.roster where name = '다른기수';
insert into storage.objects (bucket_id, name) select 'photos', photo_path from public.roster_prefill pf
  join public.roster r on r.id = pf.roster_id where r.name = '다른기수';
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');  -- 박코드 2기 (가입함)
select pg_temp.check((select count(*) from public.roster_preview() where name in ('미가입', '사진없음')) = 2, '같은 기수 미가입자 보임');
select pg_temp.check((select count(*) from public.roster_preview() where name = '다른기수') = 0, '다른 기수는 안 보임');
select pg_temp.check((select count(*) from public.roster_preview() where name = '최초대') = 0, '가입한 사람은 미리 보기에서 빠짐');
select pg_temp.check((select photo_path from public.roster_preview() where name = '미가입') like 'import/%', '사진 경로 받음');
select pg_temp.check((select count(*) from storage.objects where name like 'import/%') = 1, '같은 기수 미가입자 사진만 읽힘');
select pg_temp.check((select count(*) from public.roster_prefill) = 0, '전화 같은 나머지 정리본은 여전히 못 봄');
update public.roster set preview_hidden = true where name = '미가입';
reset role;
select pg_temp.check((select count(*) from public.roster where preview_hidden) = 0, '일반 회원은 숨김 표시를 못 바꿈');
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');  -- 관리자가 숨김
update public.roster set preview_hidden = true where name = '미가입';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.roster_preview() where name = '미가입') = 0, '숨기면 이름이 안 보임');
select pg_temp.check((select count(*) from storage.objects where name like 'import/%') = 0, '숨기면 사진도 안 읽힘');

set role anon; select pg_temp.as_user(null);
select pg_temp.expect_error($$select * from public.roster_preview()$$, '로그인 안 하면 호출 불가');
reset role;
\echo PREVIEW TESTS PASSED
