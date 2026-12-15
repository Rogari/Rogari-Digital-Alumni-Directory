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

-- 교수진 게시 근거
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');  -- 관리자
select pg_temp.expect_error($$insert into public.faculty (name) values ('근거없음')$$, '게시 근거 없이 교수진 등록');
select pg_temp.expect_error($$insert into public.faculty (name, consent_basis, photo_path) values ('사진교수', 'public_info', 'faculty/a/x.jpg')$$, '동의 없이 교수 사진');
insert into public.faculty (name, consent_basis, photo_path) values ('동의교수', 'consent', 'faculty/a/y.jpg');
select pg_temp.check((select consent_checked_at is not null from public.faculty where name = '동의교수'), '교수진 게시 근거 기록');
reset role;
select pg_temp.check(public.keepalive() = 'ok', '이력 1년 정리 keepalive');
\echo LEGAL TESTS PASSED
