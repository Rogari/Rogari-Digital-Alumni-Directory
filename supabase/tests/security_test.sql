-- 로컬 시험: psql -v ON_ERROR_STOP=1 -f stubs.sql -f ../migrations/0001_init.sql -f security_test.sql
\set QUIET on
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false); end $$;
create or replace function pg_temp.expect_error(sql text, label text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'PASS (막힘) %: %', label, sqlerrm; return; end;
  raise exception 'FAIL: % 가 허용됨', label;
end $$;
create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin if cond then raise notice 'PASS %', label; else raise exception 'FAIL %', label; end if; end $$;

-- 명단과 사용자 준비
insert into public.roster (name, cohort, email) values
  ('김관리', 1, 'admin@ex.com'), ('이동문', 2, 'lee@ex.com'), ('박코드', 2, 'park@roster.com'), ('최초대', 3, null);
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@ex.com', now()),
  ('00000000-0000-0000-0000-00000000000b', 'lee@ex.com', now()),
  ('00000000-0000-0000-0000-00000000000c', 'park.google@gmail.com', now()),
  ('00000000-0000-0000-0000-00000000000d', 'choi@gmail.com', now()),
  ('00000000-0000-0000-0000-00000000000e', 'stranger@gmail.com', now()),
  ('00000000-0000-0000-0000-00000000000f', 'lee@ex.com.unconfirmed', null);

set role authenticated;
-- 1. 명단 이메일로 로그인하면 자동 승인
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select status from public.bootstrap_member()) = 'approved', '명단 이메일 자동 승인');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select status from public.bootstrap_member()) = 'approved', '명단 이메일 자동 승인 2');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select status from public.bootstrap_member()) = 'pending', '명단에 없는 이메일은 대기');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d'); select public.bootstrap_member();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e'); select public.bootstrap_member();

-- 2. 대기 회원은 명부, 게시판, 명단을 볼 수 없음
select pg_temp.check((select count(*) from public.directory) = 0, '대기 회원은 명부 0건');
select pg_temp.check((select count(*) from public.members) = 1, '대기 회원은 자기 행만');
select pg_temp.check((select count(*) from public.roster) = 0, '대기 회원은 명단 못 봄');
select pg_temp.expect_error($$update public.members set status='approved' where id=auth.uid()$$, '스스로 승인');
select pg_temp.expect_error($$update public.members set role='admin' where id=auth.uid()$$, '스스로 관리자');
select pg_temp.expect_error($$insert into public.posts (title, body, author_id) values ('x','y',auth.uid())$$, '대기 회원 글쓰기');

-- 3. 관리자 지정(SQL 편집기에서 하는 것과 같음)
reset role; select pg_temp.as_user(null);
update public.members set role = 'admin' where email = 'admin@ex.com';
set role authenticated;

-- 4. 명단 이메일 코드: 서비스 함수가 발급, 회원이 확인
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error($$select * from public.issue_roster_code(auth.uid(), '박코드', 2::smallint)$$, '회원이 직접 코드 발급');
reset role;
create temp table issued as select * from public.issue_roster_code('00000000-0000-0000-0000-00000000000c', '박 코드', 2::smallint);
grant select on issued to authenticated;
set role authenticated;
select pg_temp.check(not public.verify_roster_code('000000x'), '틀린 코드 거부');
select pg_temp.check(public.verify_roster_code((select code from issued)), '맞는 코드 승인');
select pg_temp.check(public.my_status() = 'approved' and (select cohort from public.members where id = auth.uid()) = 2, '코드 승인 후 기수 연결');

-- 5. 초대 코드
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error($$select public.admin_create_invite(4)$$, '일반 회원 초대 코드 생성');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table inv as select public.admin_create_invite(4, '최초대 카톡') as code;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check(not public.redeem_invite('AAAA-BBBB'), '없는 초대 코드 거부');
select pg_temp.check(public.redeem_invite(lower((select code from inv))), '초대 코드 승인(소문자도 허용)');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select pg_temp.check(not public.redeem_invite((select code from inv)), '사용한 초대 코드 재사용 거부');

-- 6. 명단에 없는 사람은 관리자 수동 승인
select public.request_manual_approval('3기 청강생입니다');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.members where status='pending') = 1, '관리자가 대기 목록 봄');
select public.admin_set_status('00000000-0000-0000-0000-00000000000e', 'approved');
select pg_temp.check((select verified_via from public.members where id='00000000-0000-0000-0000-00000000000e') = 'manual', '수동 승인');

-- 7. 공개 범위
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');  -- 이동문 2기
update public.members set phone = '010-1111-2222', company = '네이버' where id = auth.uid();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');  -- 박코드 2기
update public.members set phone = '010-3333-4444' where id = auth.uid();
update public.member_privacy set phone = 'cohort' where member_id = auth.uid();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');  -- 최초대 3기
select pg_temp.check((select phone from public.directory where name='이동문') is null, '비공개 전화번호 숨김');
select pg_temp.check((select company from public.directory where name='이동문') = '네이버', '전체 공개 직장 보임');
select pg_temp.check((select phone from public.directory where name='박코드') is null, '같은 기수만: 다른 기수에게 숨김');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select phone from public.directory where name='박코드') = '010-3333-4444', '같은 기수만: 같은 기수에게 보임');
select pg_temp.check((select count(*) from public.members) = 1, '승인 회원도 원본 표는 자기 행만');
select pg_temp.expect_error($$update public.members set cohort = 5 where id = auth.uid()$$, '승인 후 기수 변경');

-- 8. 변경 이력
select pg_temp.check((select count(*) from public.member_history where member_id = auth.uid()) >= 2, '변경 이력 기록');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.member_history where member_id = '00000000-0000-0000-0000-00000000000b') = 0, '남의 이력 못 봄');

-- 9. 게시판
select pg_temp.expect_error($$insert into public.posts (board, title, author_id) values ('notice','공지',auth.uid())$$, '일반 회원 공지');
insert into public.posts (board, title, body, author_id, pinned) values ('free', '안녕하세요', '본문', auth.uid(), true);
select pg_temp.check((select pinned from public.posts where title='안녕하세요') = false, '일반 회원 고정 무시');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.posts) = 1, '다른 회원 글 보임');
update public.posts set title = '해킹' where title = '안녕하세요';
select pg_temp.check((select title from public.posts limit 1) = '안녕하세요', '남의 글 수정 안 됨');
insert into public.reports (target_type, target_id, reporter_id, reason) select 'post', id, auth.uid(), '광고' from public.posts limit 1;
select pg_temp.check((select count(*) from public.reports) = 0, '신고는 관리자만 봄');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_handle_report((select id from public.reports limit 1), true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.posts) = 0, '숨긴 글 안 보임');

-- 10. 소모임
insert into public.groups (name, join_policy) values ('LLM 스터디', 'approval');
select pg_temp.check((select status from public.groups) = 'pending', '소모임은 승인 대기로 개설');
update public.groups set status = 'active';
select pg_temp.check((select status from public.groups) = 'pending', '모임장이 스스로 승인 못함');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_set_group_status((select id from public.groups), 'active');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error($$insert into public.group_members (group_id, member_id, active) select id, auth.uid(), true from public.groups$$, '승인제 소모임 바로 가입');
insert into public.group_members (group_id, member_id, active) select id, auth.uid(), false from public.groups;
select pg_temp.expect_error($$insert into public.posts (group_id, title, author_id) select id, '모임글', auth.uid() from public.groups$$, '승인 전 소모임 글쓰기');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
update public.group_members set active = true where member_id = '00000000-0000-0000-0000-00000000000c';
insert into public.posts (group_id, title, author_id) select id, '모임 공지', auth.uid() from public.groups;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.posts where group_id is not null) = 1, '모임장 승인 후 소모임 글 보임');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.posts where group_id is not null) = 0, '비멤버는 소모임 글 못 봄');

-- 11. 일정
select pg_temp.expect_error($$insert into public.events (title, starts_at, created_by) values ('송년회', now(), auth.uid())$$, '일반 회원 전체 일정 등록');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.events (title, starts_at, created_by) values ('송년회', now() + interval '6 days', auth.uid());
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into public.event_rsvps (event_id, member_id, status) select id, auth.uid(), 'yes' from public.events;
select pg_temp.check((select count(*) from public.event_rsvps) = 1, '참석 응답');

-- 12. 관리자, 사용량, 익명
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select member_count from public.admin_usage()) = 5, '사용량 조회');
select pg_temp.expect_error($$select public.admin_set_role(auth.uid(), 'member')$$, '마지막 관리자 강등');
select pg_temp.check((select count(*) from public.admin_logs) >= 4, '관리 기록');
reset role; set role anon; select pg_temp.as_user(null);
select pg_temp.expect_error($$select count(*) from public.directory$$, '익명 명부');
select pg_temp.expect_error($$select count(*) from public.members$$, '익명 회원 표');
select pg_temp.check(public.keepalive() = 'ok', '익명 keepalive');

-- 13. 탈퇴
reset role; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.withdraw_self();
reset role;
select pg_temp.check(not exists (select 1 from public.members where id = '00000000-0000-0000-0000-00000000000b'), '탈퇴 시 회원 정보 삭제');
select pg_temp.check((select claimed_by from public.roster where name = '이동문') is null, '탈퇴 시 명단 연결 해제');
select pg_temp.check(exists (select 1 from public.member_history where member_id = '00000000-0000-0000-0000-00000000000b'), '탈퇴 후 이력 30일 보관');
\echo ALL TESTS PASSED
