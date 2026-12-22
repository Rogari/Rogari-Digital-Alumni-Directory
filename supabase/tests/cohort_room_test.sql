-- 기수 방 시험 (fixes_test.sql 뒤에 이어서 실행)
-- 남은 회원: a 관리자 1기, c 박코드 2기·3기(박사), d 최초대 3기. 아래에서 c 를 2기·4기로 바꿔 시험해요.
reset role;
select pg_temp.as_user(null);
\i ../migrations/0011_cohort_rooms.sql
\i ../migrations/0011_cohort_rooms.sql
update public.enrollments set cohort = 4 where member_id = '00000000-0000-0000-0000-00000000000c' and cohort = 3;
insert into storage.objects (bucket_id, name) values
  ('photos', 'posts/00000000-0000-0000-0000-00000000000c/room.jpg'), ('photos', 'posts/00000000-0000-0000-0000-00000000000c/t-room.jpg'),
  ('photos', 'posts/00000000-0000-0000-0000-00000000000c/open.jpg'), ('photos', 'posts/00000000-0000-0000-0000-00000000000d/three.jpg');
set role authenticated;

-- 석사 2기·박사 4기: 두 방 모두 쓰고, 안 다닌 방은 못 씀
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into public.posts (title, author_id, cohort) values ('2기 글', auth.uid(), 2), ('4기 글', auth.uid(), 4);
insert into public.posts (title, author_id) values ('전체 글', auth.uid());
select pg_temp.check((select count(*) from public.posts where title in ('2기 글', '4기 글')) = 2, '두 기수 방 글쓰기');
select pg_temp.expect_error($$insert into public.posts (title, author_id, cohort) values ('3기 침입', auth.uid(), 3)$$, '안 다닌 기수 방 글쓰기');
select pg_temp.expect_error($$insert into public.posts (title, author_id, cohort, board) values ('공지', auth.uid(), 2, 'notice')$$, '일반 회원이 기수 방 공지');
insert into public.post_photos (post_id, path, thumb_path)
select id, 'posts/00000000-0000-0000-0000-00000000000c/room.jpg', 'posts/00000000-0000-0000-0000-00000000000c/t-room.jpg' from public.posts where title = '2기 글';
insert into public.post_photos (post_id, path, thumb_path)
select id, 'posts/00000000-0000-0000-0000-00000000000c/open.jpg', 'posts/00000000-0000-0000-0000-00000000000c/open.jpg' from public.posts where title = '전체 글';
insert into public.comments (post_id, author_id, body) select id, auth.uid(), '2기 댓글' from public.posts where title = '2기 글';
update public.posts set cohort = 3, title = '2기 글 고침' where title = '2기 글';
select pg_temp.check((select cohort from public.posts where title = '2기 글 고침') = 2, '고쳐도 다른 방으로 못 옮김');
update public.posts set cohort = null where title = '2기 글 고침';
select pg_temp.check((select cohort from public.posts where title = '2기 글 고침') = 2, '고쳐도 전체 글로 안 바뀜');

insert into public.events (title, starts_at, cohort, created_by) values ('2기만 일정', now() + interval '1 day', 2, auth.uid());
insert into public.event_rsvps (event_id, member_id, status) select id, auth.uid(), 'yes' from public.events where title = '2기만 일정';
select pg_temp.check((select count(*) from public.events where title = '2기만 일정') = 1, '내 기수 일정 봄');

-- 3기 동문: 다른 방의 글, 댓글, 사진은 못 봄
reset role;
create temp table room as select id, (select id from public.events where title = '2기만 일정') as event from public.posts where title = '2기 글 고침';
grant select on room to authenticated;
insert into public.events (title, starts_at, created_by) values ('모두의 일정', now() + interval '1 day', '00000000-0000-0000-0000-00000000000a');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.posts where cohort in (2, 4)) = 0, '다른 기수 방 글 못 봄');
select pg_temp.check((select count(*) from public.comments where body = '2기 댓글') = 0, '다른 기수 방 댓글 못 봄');
select pg_temp.check((select count(*) from public.post_photos where path like '%room.jpg') = 0, '다른 기수 방 사진 목록 못 봄');
select pg_temp.check((select count(*) from storage.objects where name like '%room.jpg') = 0, '다른 기수 방 사진 파일 못 엶');
select pg_temp.check((select count(*) from storage.objects where name like '%/open.jpg') = 1, '전체 글 사진 파일은 엶');
select pg_temp.check((select count(*) from public.events where cohort = 2) = 0, '다른 기수 일정 못 봄');
select pg_temp.check((select count(*) from public.event_rsvps where event_id = (select event from room)) = 0, '다른 기수 일정 참석자 못 봄');
select pg_temp.expect_error($$insert into public.event_rsvps (event_id, member_id, status) select event, auth.uid(), 'yes' from room$$, '다른 기수 일정에 참석 응답');
select pg_temp.check((select count(*) from public.events where title = '모두의 일정') = 1, '전체 일정은 봄');
select pg_temp.expect_error($$insert into public.comments (post_id, author_id, body) select id, auth.uid(), '침입' from room$$, '다른 기수 방에 댓글');
insert into public.posts (title, author_id, cohort) values ('3기 글', auth.uid(), 3);
insert into public.post_photos (post_id, path, thumb_path)
select id, 'posts/00000000-0000-0000-0000-00000000000c/room.jpg', 'posts/00000000-0000-0000-0000-00000000000c/t-room.jpg' from public.posts where title = '3기 글';
select pg_temp.check((select count(*) from storage.objects where name like '%room.jpg') = 0, '남의 사진 경로를 내 글에 적어도 못 엶');
select pg_temp.check((select count(*) from storage.objects where name like '%/three.jpg') = 1, '내가 올린 파일은 봄');

-- 관리자(1기): 모든 방을 보지만 다른 기수 방에 글은 못 씀
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.posts where cohort in (2, 3, 4)) = 3, '관리자는 모든 방 글 봄');
select pg_temp.check((select count(*) from storage.objects where name like '%room.jpg') = 2, '관리자는 방 사진 봄');
select pg_temp.check((select count(*) from public.events where title = '2기만 일정') = 1, '관리자는 기수 일정 봄');
select pg_temp.expect_error($$insert into public.posts (title, author_id, cohort) values ('관리자 글', auth.uid(), 2)$$, '관리자도 다른 기수 방 글쓰기');
insert into public.posts (title, author_id, cohort, board) values ('1기 공지', auth.uid(), 1, 'notice');

-- 대기 회원은 과정이 있어도 못 봄
reset role;
select pg_temp.as_user(null);
insert into public.enrollments (member_id, cohort) values ('00000000-0000-0000-0000-00000000000e', 2);
update public.members set status = 'suspended' where id = '00000000-0000-0000-0000-00000000000e';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select pg_temp.check((select count(*) from public.posts) = 0, '승인되지 않은 회원은 자기 기수 방도 못 봄');
select pg_temp.check((select count(*) from storage.objects where name like 'posts/%') = 0, '승인되지 않은 회원은 글 사진 못 엶');

-- 알림은 그 기수에게만, 방 공지도 전체로 나가지 않음 (group_test.sql 이 알림 함수를 test_notes 에 적는 흉내로 바꿔 둠)
reset role;
select pg_temp.as_user(null);
select pg_temp.check((select audience from public.test_notes where title = '[2기 방] 새 글') = 'cohort:2', '2기 방 새 글 알림은 2기에게만');
select pg_temp.check((select kind || ' ' || audience from public.test_notes where title = '[1기 방] 새 글') = 'group cohort:1', '방 공지는 전체 공지 알림이 아님');
select pg_temp.expect_error($$insert into public.posts (title, cohort, group_id) select '둘 다', 2, min(id) from public.groups$$, '기수 방이면서 소모임 글');

-- 과정이 바뀌면 방도 바로 바뀜
update public.enrollments set cohort = 5 where member_id = '00000000-0000-0000-0000-00000000000d' and cohort = 3;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.posts where cohort = 3) = 0, '기수가 바뀌면 예전 방은 닫힘');
reset role;
select pg_temp.as_user(null);
\echo COHORT ROOM TESTS PASSED
