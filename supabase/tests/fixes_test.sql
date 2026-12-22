-- 점검 수정 시험 (enrollment_test.sql 뒤에 이어서 실행)
reset role;
-- 과정이 모두 지워진 명단 줄은 다시 채워짐
insert into public.roster (name, cohort) values ('지워짐', 6);
delete from public.enrollments where roster_id = (select id from public.roster where name = '지워짐');
\i ../migrations/0010_fixes.sql
\i ../migrations/0010_fixes.sql
select pg_temp.check((select count(*) from public.enrollments e join public.roster r on r.id = e.roster_id where r.name = '지워짐' and e.cohort = 6 and e.note is not null) = 1, '비어 있던 명단 과정 채움 (두 번 실행해도 한 줄)');

-- 숨김 해제
insert into public.posts (title, author_id, hidden) values ('숨긴 글', '00000000-0000-0000-0000-00000000000d', true);
insert into public.comments (post_id, author_id, body, hidden)
select id, '00000000-0000-0000-0000-00000000000d', '숨긴 댓글', true from public.posts where title = '숨긴 글';
create temp table fx as select (select id from public.posts where title = '숨긴 글') as post, (select id from public.comments where body = '숨긴 댓글') as comment;
grant select on fx to authenticated;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.expect_error($$select public.admin_unhide('post', (select post from fx))$$, '일반 회원이 숨김 해제');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_unhide('post', (select post from fx));
select public.admin_unhide('comment', (select comment from fx));
select pg_temp.expect_error($$select public.admin_unhide('post', (select post from fx))$$, '안 숨긴 글 숨김 해제');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.posts where title = '숨긴 글') = 1, '다시 보이는 글');
select pg_temp.check((select count(*) from public.comments where body = '숨긴 댓글') = 1, '다시 보이는 댓글');

-- 모임장의 사진 파일 삭제 권한
reset role;
select pg_temp.as_user(null);
insert into public.groups (name, leader_id, status) values ('사진모임', '00000000-0000-0000-0000-00000000000c', 'active');
insert into public.posts (title, author_id, group_id) select '모임 사진', '00000000-0000-0000-0000-00000000000d', id from public.groups where name = '사진모임';
insert into public.post_photos (post_id, path, thumb_path)
select id, 'posts/00000000-0000-0000-0000-00000000000d/a.jpg', 'profiles/00000000-0000-0000-0000-00000000000a/me.jpg' from public.posts where title = '모임 사진';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check(public.leads_photo_post('posts/00000000-0000-0000-0000-00000000000d/a.jpg'), '모임장은 소모임 글 사진 삭제 가능');
select pg_temp.check(not public.leads_photo_post('profiles/00000000-0000-0000-0000-00000000000a/me.jpg'), '글에 적힌 남의 사진은 삭제 불가');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check(not public.leads_photo_post('posts/00000000-0000-0000-0000-00000000000d/a.jpg'), '모임장이 아니면 해당 없음');

-- 탈퇴해도 명단 과정은 그대로, 다시 가입하면 이어짐
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f');
select public.withdraw_self();
reset role;
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from public.members where id = '00000000-0000-0000-0000-00000000000f') = 0, '탈퇴 완료');
select pg_temp.check((select array_agg(e.cohort || e.degree::text order by e.cohort) from public.enrollments e join public.roster r on r.id = e.roster_id
  where r.name = '두과정' and e.member_id is null) = '{1master,5phd}', '탈퇴 뒤에도 명단 과정 남음');
\echo FIXES TESTS PASSED
