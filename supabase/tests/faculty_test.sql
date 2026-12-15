-- 교수진 보안 시험 (security_test.sql 뒤에 이어서 실행)
set role postgres;
\i ../migrations/0002_faculty.sql
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');  -- 관리자
insert into public.faculty (name, position, fields, email) values ('정교수', '교수', '{자연어처리}', 'prof@ex.com');
select pg_temp.check((select count(*) from public.faculty) = 1, '관리자는 교수진 등록');
update public.faculty set lab = 'NLP 연구실' where name = '정교수';
select pg_temp.check((select lab from public.faculty where name = '정교수') = 'NLP 연구실', '관리자는 교수진 수정');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');  -- 승인된 일반 회원
select pg_temp.check((select count(*) from public.faculty) = 1, '승인 회원은 교수진 조회');
select pg_temp.expect_error($$insert into public.faculty (name) values ('가짜')$$, '일반 회원 교수진 등록');
update public.faculty set lab = 'x';
select pg_temp.check((select lab from public.faculty where name = '정교수') = 'NLP 연구실', '일반 회원 수정은 반영 안 됨');
delete from public.faculty;
select pg_temp.check((select count(*) from public.faculty) = 1, '일반 회원 삭제는 반영 안 됨');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ff');  -- 회원 아님(승인 전과 같음)
select pg_temp.check((select count(*) from public.faculty) = 0, '승인 전에는 교수진 안 보임');
set role anon;
select pg_temp.expect_error($$select * from public.faculty$$, '로그인 안 한 사람 교수진 조회');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($$insert into public.faculty (name, homepage) values ('위험', 'javascript:alert(1)')$$, '홈페이지 주소 형식 검사');
delete from public.faculty where name = '정교수';
select pg_temp.check((select count(*) from public.faculty) = 0, '관리자는 교수진 삭제');
insert into storage.objects (bucket_id, name) values ('photos', 'faculty/00000000-0000-0000-0000-00000000000a/p.jpg');
select pg_temp.check(true, '관리자는 교수진 사진 올림');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('photos', 'faculty/00000000-0000-0000-0000-00000000000c/p.jpg')$$, '일반 회원 교수진 사진 올리기');
select pg_temp.check((select count(*) from storage.objects where name like 'faculty/%') = 1, '승인 회원은 교수진 사진 볼 수 있음');
insert into storage.objects (bucket_id, name) values ('photos', 'profiles/00000000-0000-0000-0000-00000000000c/me.jpg');
select pg_temp.check(true, '기존 프로필 사진 올리기는 그대로');
reset role;
\echo FACULTY TESTS PASSED
