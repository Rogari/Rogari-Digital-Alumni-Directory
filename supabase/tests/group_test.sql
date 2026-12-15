-- 소모임 초대·가입 승인·일정 시험 (notify_test.sql 뒤에 이어서 실행)
-- 사람: a 관리자, c 모임장, d·e 일반 회원
reset role;
-- 알림 함수 흉내: 보낼 알림을 대기열 대신 시험용 표에 적습니다(0004 가 깔려 있으면 바꿔치기).
create table public.test_notes (kind text, audience text, title text, target uuid);
grant all on public.test_notes to authenticated;
create or replace function public.enqueue_notification(p_kind text, p_audience text, p_title text, p_body text, p_url text,
  p_target uuid default null, p_actor uuid default auth.uid()) returns void language sql security definer as $$
  insert into public.test_notes values (p_kind, p_audience, p_title, p_target);
$$;
\i ../migrations/0005_group_invites.sql
\i ../migrations/0005_group_invites.sql
set role authenticated;

-- 준비: c가 승인제 소모임을 열고 관리자가 승인
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into public.groups (name, join_policy) values ('러닝 모임', 'approval');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_set_group_status((select id from public.groups where name = '러닝 모임'), 'active');
create temp table g as select id from public.groups where name = '러닝 모임';
grant select on g to authenticated;

-- 1. 초대
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.expect_error($$select public.invite_to_group((select id from g), '00000000-0000-0000-0000-00000000000e')$$, '멤버 아닌 사람이 초대');
select pg_temp.expect_error($$insert into public.group_invites (group_id, member_id, invited_by) select id, auth.uid(), auth.uid() from g$$, '초대 표에 직접 쓰기');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.invite_to_group((select id from g), '00000000-0000-0000-0000-00000000000d');
select public.invite_to_group((select id from g), '00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.group_invites) = 1, '모임장 초대 (중복은 한 번)');
select pg_temp.expect_error($$select public.invite_to_group((select id from g), '00000000-0000-0000-0000-00000000000c')$$, '이미 멤버 초대');
select pg_temp.expect_error($$select public.invite_to_group((select id from g), '00000000-0000-0000-0000-00000000000f')$$, '없는 회원 초대');
select pg_temp.check((select count(*) from public.test_notes where target = '00000000-0000-0000-0000-00000000000d' and title like '%초대%') = 1, '초대 알림');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select pg_temp.check((select count(*) from public.group_invites) = 0, '남의 초대는 안 보임');
select pg_temp.expect_error($$select public.respond_group_invite((select id from g), true)$$, '받지 않은 초대 수락');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.group_invites) = 1, '내 초대는 보임');
select public.respond_group_invite((select id from g), true);
select pg_temp.check(public.is_group_member((select id from g)), '초대 수락하면 승인 없이 멤버');
select pg_temp.check((select count(*) from public.group_invites) = 0, '수락하면 초대 사라짐');
select pg_temp.check((select count(*) from public.test_notes where target = '00000000-0000-0000-0000-00000000000c' and title like '%새 멤버%') = 1, '모임장에게 새 멤버 알림');

-- 2. 가입 신청과 승인·거절
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into public.group_members (group_id, member_id, active) select id, auth.uid(), false from g;
select pg_temp.check((select count(*) from public.test_notes where target = '00000000-0000-0000-0000-00000000000c' and title like '%가입 신청%') = 1, '모임장에게 가입 신청 알림');
select pg_temp.expect_error($$select public.decide_group_join((select id from g), auth.uid(), true)$$, '스스로 승인');
update public.group_members set active = true where member_id = auth.uid();
select pg_temp.check(not public.is_group_member((select id from g)), '직접 고쳐서 승인 못함');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.expect_error($$select public.decide_group_join((select id from g), '00000000-0000-0000-0000-00000000000e', true)$$, '일반 멤버가 승인');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
update public.group_members set member_id = '00000000-0000-0000-0000-00000000000a' where member_id = '00000000-0000-0000-0000-00000000000e';
select pg_temp.check((select count(*) from public.group_members where member_id = '00000000-0000-0000-0000-00000000000a' and group_id = (select id from g)) = 0, '모임장이 신청자를 바꿔치기 못함');
select public.decide_group_join((select id from g), '00000000-0000-0000-0000-00000000000e', false);
select pg_temp.check((select count(*) from public.group_members where member_id = '00000000-0000-0000-0000-00000000000e' and group_id = (select id from g)) = 0, '거절하면 신청 삭제');
select pg_temp.check((select count(*) from public.test_notes where target = '00000000-0000-0000-0000-00000000000e' and title like '%거절%') = 1, '거절 알림');
select pg_temp.expect_error($$select public.decide_group_join((select id from g), '00000000-0000-0000-0000-00000000000e', true)$$, '신청 없는 사람 승인');
-- 신청한 사람을 모임장이 초대하면 바로 승인
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into public.group_members (group_id, member_id, active) select id, auth.uid(), false from g;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.invite_to_group((select id from g), '00000000-0000-0000-0000-00000000000e');
select pg_temp.check((select active from public.group_members where member_id = '00000000-0000-0000-0000-00000000000e' and group_id = (select id from g)), '신청자 초대는 바로 승인');
select pg_temp.check((select count(*) from public.test_notes where target = '00000000-0000-0000-0000-00000000000e' and title like '%승인%') = 1, '승인 알림');

-- 3. 소모임 일정과 참석 응답
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.expect_error($$insert into public.events (title, starts_at, group_id, created_by) select '번개', now(), id, auth.uid() from g$$, '일반 멤버 소모임 일정 등록');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into public.events (title, starts_at, group_id, created_by) select '토요 러닝', now() + interval '3 days', id, auth.uid() from g;
create temp table ev as select id from public.events where title = '토요 러닝';
grant select on ev to authenticated;
insert into public.event_rsvps (event_id, member_id, status) select id, auth.uid(), 'yes' from ev;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into public.event_rsvps (event_id, member_id, status) select id, auth.uid(), 'no' from ev;
select pg_temp.expect_error($$insert into public.event_rsvps (event_id, member_id, status) select id, '00000000-0000-0000-0000-00000000000e', 'no' from ev$$, '남의 참석 응답');
select pg_temp.check((select count(*) filter (where status = 'yes') = 1 and count(*) filter (where status = 'no') = 1 from public.event_rsvps where event_id = (select id from ev)), '멤버가 참석·불참 명단을 봄');
update public.events set title = '바꿈' where id = (select id from ev);
select pg_temp.check((select title from public.events where id = (select id from ev)) = '토요 러닝', '일반 멤버는 일정 못 고침');
-- 모임장을 넘기면 새 모임장이 일정을 관리
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
update public.groups set leader_id = '00000000-0000-0000-0000-00000000000d' where id = (select id from g);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
update public.events set title = '토요 러닝 (장소 변경)' where id = (select id from ev);
select pg_temp.check((select title from public.events where id = (select id from ev)) = '토요 러닝 (장소 변경)', '새 모임장이 일정 수정');
select pg_temp.expect_error($$update public.events set group_id = null, cohort = null where id = (select id from ev) returning id$$, '소모임 일정을 전체 일정으로 바꾸기');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.event_rsvps where event_id = (select id from ev)) = 2, '관리자도 명단 봄');
reset role;
select pg_temp.as_user(null);
\echo GROUP TESTS PASSED
