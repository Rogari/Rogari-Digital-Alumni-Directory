-- 동의 기록과 선택 항목 보호 시험 (faculty_test.sql 뒤에 이어서 실행)
reset role;
\i ../migrations/0003_legal.sql
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');  -- 승인된 일반 회원
select pg_temp.expect_error($$select public.record_consent('2026-12-15', true, true, false, false)$$, '만 14세 확인 없이 동의');
select pg_temp.expect_error($$select public.record_consent('2000-01-01', true, true, true, false)$$, '옛 버전으로 동의');
select pg_temp.expect_error($$update public.members set consent_version = '2026-12-15' where id = auth.uid()$$, '동의 버전 직접 수정');
select public.record_consent('2026-12-15', true, true, true, false);
select pg_temp.check((select consent_version = '2026-12-15' and not optional_consent and consent_at is not null from public.members where id = auth.uid()), '필수 동의 기록');
select pg_temp.check((select count(*) from public.consent_log where member_id = auth.uid()) = 1, '동의 기록 한 줄');
select pg_temp.expect_error($$update public.members set phone = '010-1111-2222' where id = auth.uid()$$, '선택 동의 없이 전화 저장');
update public.members set email = 'park@new.com' where id = auth.uid();
select pg_temp.check((select email from public.members where id = auth.uid()) = 'park@new.com', '필수 항목은 저장됨');
select public.record_consent('2026-12-15', true, true, true, true);
update public.members set phone = '010-1111-2222', company = '회사' where id = auth.uid();
select pg_temp.check((select phone from public.members where id = auth.uid()) = '010-1111-2222', '선택 동의 후 전화 저장');
select public.record_consent('2026-12-15', true, true, true, false);
select pg_temp.check((select phone is null and company is null from public.members where id = auth.uid()), '선택 동의 철회 시 선택 항목 삭제');
select pg_temp.check((select count(*) from public.consent_log) = 3, '본인 동의 기록만 보임');
select pg_temp.expect_error($$insert into public.consent_log (member_id, version, terms, privacy, age14, optional_profile) values (auth.uid(), 'x', true, true, true, true)$$, '동의 기록 직접 추가');

-- 교수진 이메일 동의
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');  -- 관리자
insert into public.faculty (name, position, email, consent_status) values ('동의교수', '교수', 'prof@ex.com', 'agreed');
select pg_temp.check((select consent_status from public.faculty where name = '동의교수') = 'pending', '관리자가 동의 상태를 정할 수 없음');
select pg_temp.expect_error($$update public.faculty set consent_status = 'agreed' where name = '동의교수'$$, '관리자 동의 상태 직접 수정');
select pg_temp.expect_error($$select * from public.issue_faculty_consent((select id from public.faculty where name = '동의교수'), auth.uid())$$, '관리자가 토큰 직접 발급');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.faculty) = 0, '동의 전 교수님은 동문에게 안 보임');
reset role;
create temp table tok as select token from public.issue_faculty_consent((select id from public.faculty where name = '동의교수'), '00000000-0000-0000-0000-00000000000a');
grant select on tok to anon, authenticated;
select pg_temp.expect_error($$select * from public.issue_faculty_consent((select id from public.faculty where name = '동의교수'), '00000000-0000-0000-0000-00000000000c')$$, '일반 회원 id 로 발급');
set role anon; select pg_temp.as_user(null);
select pg_temp.check((select name from public.faculty_consent_view((select token from tok))) = '동의교수', '링크로 미리 보기');
select pg_temp.check((select count(*) from public.faculty_consent_view('x')) = 0, '틀린 토큰은 빈 결과');
select pg_temp.check(public.faculty_consent_respond((select token from tok), true) = 'agreed', '교수님 동의');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.faculty) = 1, '동의 후 동문에게 보임');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update public.faculty set sort_order = 5 where name = '동의교수';
select pg_temp.check((select consent_status from public.faculty where name = '동의교수') = 'agreed', '순서만 바꾸면 동의 유지');
update public.faculty set bio = '새 소개' where name = '동의교수';
select pg_temp.check((select consent_status from public.faculty where name = '동의교수') = 'pending', '내용 바꾸면 다시 동의 필요');
reset role;
select pg_temp.expect_error($$select * from public.issue_faculty_consent((select id from public.faculty where name = '동의교수'), '00000000-0000-0000-0000-00000000000a')$$, '10분 안에 다시 보내기');
select set_config('app.trusted', 'on', false); update public.faculty set consent_requested_at = now() - interval '1 hour'; select set_config('app.trusted', 'off', false);
truncate tok; insert into tok select token from public.issue_faculty_consent((select id from public.faculty where name = '동의교수'), '00000000-0000-0000-0000-00000000000a');
set role anon;
select pg_temp.check(public.faculty_consent_respond((select token from tok), true) = 'agreed', '다시 동의');
select pg_temp.check(public.faculty_consent_respond((select token from tok), false) = 'withdrawn', '교수님 동의 철회');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.faculty) = 0, '철회 후 동문에게 안 보임');
reset role;
select pg_temp.check(public.keepalive() = 'ok', '이력 1년 정리 keepalive');
\echo LEGAL TESTS PASSED
