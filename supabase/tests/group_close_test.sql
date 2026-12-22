-- 소모임 닫기·삭제 시험 (cohort_room_test.sql 뒤에 이어서 실행)
-- 사람: a 관리자, c 모임장, d 멤버, e 소모임 밖(승인)
reset role;
select pg_temp.as_user(null);
\i ../migrations/0013_group_close.sql
\i ../migrations/0013_group_close.sql
update public.members set status = 'approved' where id = '00000000-0000-0000-0000-00000000000e';
insert into public.groups (name, leader_id, created_by, status) values
  ('닫을 모임', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'active'),
  ('남을 모임', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'active');
create temp table cg as select id from public.groups where name = '닫을 모임';
grant select on cg to authenticated;
insert into public.group_members (group_id, member_id, active) select id, u::uuid, act from cg, (values
  ('00000000-0000-0000-0000-00000000000c', true), ('00000000-0000-0000-0000-00000000000d', true), ('00000000-0000-0000-0000-00000000000e', false)) v(u, act);
insert into public.group_invites (group_id, member_id) select id, '00000000-0000-0000-0000-00000000000a' from cg;
insert into public.posts (title, author_id, group_id) select '모임 글', '00000000-0000-0000-0000-00000000000d', id from cg;
insert into public.posts (title, author_id, group_id) select '탈퇴자 글', null, id from cg;
insert into public.posts (title, author_id, group_id) select '남을 글', '00000000-0000-0000-0000-00000000000c', id from public.groups where name = '남을 모임';
insert into public.post_photos (post_id, path, thumb_path) select id, 'posts/00000000-0000-0000-0000-00000000000d/g.jpg', 'profiles/00000000-0000-0000-0000-00000000000a/me.jpg' from public.posts where title = '모임 글';
insert into public.post_photos (post_id, path, thumb_path) select id, 'posts/gone/x.jpg', 'posts/00000000-0000-0000-0000-00000000000c/keep.jpg' from public.posts where title = '탈퇴자 글';
insert into public.post_photos (post_id, path, thumb_path) select id, 'posts/00000000-0000-0000-0000-00000000000c/keep.jpg', 'posts/00000000-0000-0000-0000-00000000000c/keep.jpg' from public.posts where title = '남을 글';
insert into public.comments (post_id, author_id, body) select id, '00000000-0000-0000-0000-00000000000c', '모임 댓글' from public.posts where title = '모임 글';
insert into public.events (title, starts_at, group_id, created_by) select '모임 일정', now() + interval '1 day', id, '00000000-0000-0000-0000-00000000000c' from cg;
insert into public.event_rsvps (event_id, member_id, status) select id, '00000000-0000-0000-0000-00000000000d', 'yes' from public.events where title = '모임 일정';
create temp table cx as select (select id from public.posts where title = '모임 글') as post, (select id from public.events where title = '모임 일정') as event;
grant select on cx to authenticated;
set role authenticated;

-- 닫기 권한
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.expect_error($$select public.close_group((select id from cg))$$, '일반 멤버가 닫기');
select pg_temp.expect_error($$select public.close_group(-1)$$, '없는 소모임 닫기');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
update public.groups set status = 'closed' where id = (select id from cg);
select pg_temp.check((select status from public.groups where id = (select id from cg)) = 'active', '모임장이 상태를 직접 고치지 못함');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($$select public.admin_delete_group((select id from cg))$$, '운영 중인 소모임 바로 삭제');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.close_group((select id from cg));
select pg_temp.check((select status from public.groups where id = (select id from cg)) = 'closed', '모임장이 닫음');
select pg_temp.expect_error($$select public.close_group((select id from cg))$$, '두 번 닫기');
update public.groups set status = 'active' where id = (select id from cg);
select pg_temp.check((select status from public.groups where id = (select id from cg)) = 'closed', '모임장이 다시 열지 못함');
select pg_temp.expect_error($$select public.admin_set_group_status((select id from cg), 'active')$$, '모임장이 관리자 함수로 다시 열기');

-- 닫은 뒤: 멤버는 읽기만
select pg_temp.expect_error($$insert into public.events (title, starts_at, group_id, created_by) select '새 일정', now(), id, auth.uid() from cg$$, '닫은 소모임 일정 등록');
select pg_temp.expect_error($$select public.invite_to_group((select id from cg), '00000000-0000-0000-0000-00000000000e')$$, '닫은 소모임 초대');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.groups where id = (select id from cg)) = 1, '멤버는 닫은 소모임이 보임');
select pg_temp.check((select count(*) from public.posts where id = (select post from cx)) = 1, '멤버는 지난 글을 봄');
select pg_temp.expect_error($$insert into public.posts (title, author_id, group_id) select '새 글', auth.uid(), id from cg$$, '닫은 소모임 글쓰기');
select pg_temp.expect_error($$insert into public.comments (post_id, author_id, body) select post, auth.uid(), '새 댓글' from cx$$, '닫은 소모임 댓글');
select pg_temp.expect_error($$insert into public.event_rsvps (event_id, member_id, status) select event, auth.uid(), 'no' from cx on conflict (event_id, member_id) do update set status = 'no'$$, '닫은 소모임 참석 응답');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select pg_temp.check((select count(*) from public.groups where id = (select id from cg)) = 0, '멤버가 아니면 닫은 소모임이 안 보임');
select pg_temp.expect_error($$insert into public.group_members (group_id, member_id) select id, auth.uid() from cg$$, '닫은 소모임 가입');
select pg_temp.expect_error($$select public.admin_group_contents((select id from cg))$$, '일반 회원이 삭제 내용 보기');
insert into public.posts (title, author_id) values ('전체 글은 그대로', auth.uid());
reset role;
select pg_temp.check((select count(*) from public.group_invites where group_id = (select id from cg)) = 0
  and (select count(*) from public.group_members where group_id = (select id from cg)) = 2, '초대와 가입 신청은 지우고 멤버는 남김');
select pg_temp.check((select count(*) from public.test_notes where title = '[닫을 모임] 소모임을 닫았어요' and audience = 'group:' || (select id from cg)) = 1, '닫으면 멤버에게 알림');
set role authenticated;

-- 다시 열기 (관리자)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_set_group_status((select id from cg), 'active');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into public.comments (post_id, author_id, body) select post, auth.uid(), '다시 댓글' from cx;
select pg_temp.check((select count(*) from public.comments where body = '다시 댓글') = 1, '다시 열면 댓글을 씀');

-- 삭제 (관리자만, 닫은 뒤에만)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.close_group((select id from cg));
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error($$select public.admin_delete_group((select id from cg))$$, '모임장이 삭제');
delete from public.groups where id = (select id from cg);
select pg_temp.check((select count(*) from public.groups where id = (select id from cg)) = 1, '모임장이 표에서 직접 지우지 못함');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select c - 'paths' = '{"posts": 2, "comments": 2, "photos": 2, "events": 1, "members": 2}'::jsonb
  from public.admin_group_contents((select id from cg)) c), '지워질 내용 세기');
select pg_temp.check((select public.admin_group_contents((select id from cg)) -> 'paths') =
  '["posts/00000000-0000-0000-0000-00000000000d/g.jpg", "posts/gone/x.jpg"]'::jsonb, '남의 사진과 다른 글의 사진은 지울 목록에서 빠짐');
select public.admin_delete_group((select id from cg));
reset role;
select pg_temp.check((select count(*) from public.groups where id = (select id from cg)) = 0
  and not exists (select 1 from public.posts where group_id = (select id from cg) or title in ('모임 글', '탈퇴자 글'))
  and not exists (select 1 from public.events where title = '모임 일정')
  and not exists (select 1 from public.comments where body in ('모임 댓글', '다시 댓글')), '삭제하면 글, 댓글, 일정도 사라짐');
select pg_temp.check((select count(*) from public.posts where title = '남을 글') = 1, '다른 소모임은 그대로');
select pg_temp.check((select detail ->> 'name' from public.admin_logs where action = 'delete_group' order by id desc limit 1) = '닫을 모임', '삭제 기록에 이름이 남음');
select pg_temp.as_user(null);
\echo GROUP CLOSE TESTS PASSED
