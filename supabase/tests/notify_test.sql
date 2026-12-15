-- 알림 시험 (legal_test.sql 뒤에 이어서 실행)
-- 이 시점의 회원: a 관리자 1기, c 2기, d 3기, e(수동 승인) 모두 승인됨
reset role;
\i ../migrations/0004_notifications.sql
truncate public.notification_queue;
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-000000000010', 'new@gmail.com', now());
set role authenticated;

-- 1. 설정과 구독은 본인 것만
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into public.notification_prefs (member_id, email_types) values (auth.uid(), '{notice,comment,admin_report}');
select pg_temp.expect_error($$update public.notification_prefs set push_types = '{spam}' where member_id = auth.uid()$$, '없는 알림 종류');
select pg_temp.expect_error($$insert into public.notification_prefs (member_id) values ('00000000-0000-0000-0000-00000000000d')$$, '남의 알림 설정 만들기');
select public.save_push_subscription('https://push.example/c1', 'key', 'auth', 'iPhone');
select pg_temp.check((select count(*) from public.push_subscriptions) = 1, '내 기기 구독 저장');
select pg_temp.check((select push_consent_at is not null from public.notification_prefs where member_id = auth.uid()), '푸시 안내 동의 시각 기록');
select pg_temp.expect_error($$select p256dh from public.push_subscriptions$$, '구독 암호화 키 읽기');
select pg_temp.expect_error($$select * from public.notification_queue$$, '알림 대기열 읽기');
select pg_temp.expect_error($$insert into public.notification_queue (kind, audience, title) values ('notice', 'all', '가짜 공지')$$, '알림 대기열에 직접 넣기');
select pg_temp.expect_error($$select * from public.app_config$$, '서버 설정 읽기');
select pg_temp.expect_error($$select * from public.claim_notifications(10)$$, '회원이 알림 가져가기');
select pg_temp.expect_error($$select * from public.notification_recipients(1)$$, '회원이 받는 사람 목록 보기');
select pg_temp.expect_error($$select public.enqueue_notification('notice', 'all', 'x', 'y', '#/')$$, '회원이 알림 직접 만들기');
select pg_temp.check(public.vapid_public_key() is null, '공개 키는 읽을 수 있음(아직 없음)');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select public.save_push_subscription('https://push.example/c1', 'key2', 'auth2', 'PC');
select pg_temp.check((select count(*) from public.push_subscriptions) = 1, '같은 기기를 다른 계정이 켜면 옮겨짐');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.push_subscriptions) = 0, '옮겨진 기기는 이전 계정에서 빠짐');
select public.save_push_subscription('https://push.example/c2', 'key', 'auth', 'iPhone');
set role anon; select pg_temp.as_user(null);
select pg_temp.expect_error($$select public.save_push_subscription('https://push.example/x', 'k', 'a', null)$$, '로그인 안 하고 구독');
set role authenticated;

-- 2. 새 공지 → 동문 모두(쓴 사람 빼고), 채널은 각자 설정대로
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.posts (board, title, body, author_id) values ('notice', '총회 안내', '본문', auth.uid());
insert into public.posts (board, title, body, author_id) values ('free', '자유글', '본문', auth.uid());
reset role;
select pg_temp.check((select count(*) from public.notification_queue) = 1, '공지만 알림(자유글은 알림 없음)');
create temp table q as select * from public.notification_queue where kind = 'notice';
select pg_temp.check((select audience = 'all' and title = '새 공지' and body = '총회 안내' and url like '#/posts/%' from q), '공지 알림 내용');
select pg_temp.check(not exists (select 1 from public.notification_recipients((select id from q)) where member_id = '00000000-0000-0000-0000-00000000000a'), '쓴 사람은 받지 않음');
select pg_temp.check((select push and mail from public.notification_recipients((select id from q)) where member_id = '00000000-0000-0000-0000-00000000000c'), '이메일 켠 회원은 푸시+메일');
select pg_temp.check((select push and not mail from public.notification_recipients((select id from q)) where member_id = '00000000-0000-0000-0000-00000000000d'), '기본은 푸시만');
select pg_temp.check(not exists (select 1 from public.notification_recipients((select id from q)) where member_id = '00000000-0000-0000-0000-000000000010'), '승인 전 회원은 받지 않음');

-- 3. 내 글에 댓글 → 글쓴이에게만
truncate public.notification_queue;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into public.comments (post_id, body, author_id) select id, '참석합니다', auth.uid() from public.posts where title = '총회 안내';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.comments (post_id, body, author_id) select id, '감사합니다', auth.uid() from public.posts where title = '총회 안내';
reset role;
select pg_temp.check((select count(*) from public.notification_queue) = 1, '내 글에 내가 단 댓글은 알림 없음');
select pg_temp.check((select array_agg(member_id) from public.notification_recipients((select id from public.notification_queue)))
  = array['00000000-0000-0000-0000-00000000000a'::uuid], '댓글 알림은 글쓴이에게만');

-- 4. 신고 → 관리자에게만 (일반 회원이 관리자 알림을 켜 둬도 받지 않음)
truncate public.notification_queue;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
insert into public.reports (target_type, target_id, reporter_id, reason) select 'post', id, auth.uid(), '광고 같아요' from public.posts where title = '자유글';
reset role;
select pg_temp.check((select array_agg(member_id) from public.notification_recipients((select id from public.notification_queue where kind = 'admin_report')))
  = array['00000000-0000-0000-0000-00000000000a'::uuid], '신고 알림은 관리자에게만');
select pg_temp.check((select mail from public.notification_recipients((select id from public.notification_queue where kind = 'admin_report'))), '관리자 알림은 기본으로 메일도');

-- 5. 명단에 없는 사람의 가입 신청 → 관리자, 관리자 승인 → 본인
truncate public.notification_queue;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000010');
select public.bootstrap_member();
select public.submit_signup('신입생', 4::smallint, true);
reset role;
select pg_temp.check((select count(*) from public.notification_queue) = 0, '로그인만 해서는 관리자 알림 없음');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000010');
select public.request_manual_approval('4기 신입생입니다');
reset role;
select pg_temp.check((select count(*) from public.notification_queue where kind = 'admin_signup' and audience = 'admins' and body = '신입생 · 4기') = 1, '가입 신청 → 관리자 알림');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_set_status('00000000-0000-0000-0000-000000000010', 'approved');
reset role;
select pg_temp.check((select count(*) from public.notification_queue where kind = 'account' and target_id = '00000000-0000-0000-0000-000000000010') = 1, '승인 → 본인 알림 한 번');
select pg_temp.check((select mail from public.notification_recipients((select id from public.notification_queue where kind = 'account'))), '승인 알림은 메일로도');

-- 6. 일정: 기수 일정은 그 기수에게만
truncate public.notification_queue;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');  -- 3기
insert into public.events (title, starts_at, cohort, created_by) values ('3기 모임', '2027-01-10 10:00+00', 3, auth.uid());
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.events (title, starts_at, created_by) values ('신년회', '2027-01-20 10:00+00', auth.uid());
reset role;
select pg_temp.check((select title = '3기 새 일정' and body = '01/10 19:00 3기 모임' from public.notification_queue where audience = 'cohort:3'), '기수 일정 알림(한국 시간)');
select pg_temp.check((select count(*) from public.notification_recipients((select id from public.notification_queue where audience = 'cohort:3'))) = 0, '다른 기수는 받지 않음(본인 제외)');
select pg_temp.check((select count(*) from public.notification_recipients((select id from public.notification_queue where audience = 'all'))) >= 3, '전체 일정은 모두에게');

-- 7. 교수님 동의 결과 → 관리자에게만
truncate public.notification_queue;
select set_config('app.trusted', 'on', false);
update public.faculty set consent_status = 'agreed' where name = '동의교수';
select set_config('app.trusted', 'off', false);
select pg_temp.check((select body from public.notification_queue where kind = 'admin_faculty') = '동의교수 교수님이 프로필 게시에 동의하셨어요', '교수님 동의 → 관리자 알림');
select pg_temp.check((select array_agg(member_id) from public.notification_recipients((select id from public.notification_queue where kind = 'admin_faculty')))
  = array['00000000-0000-0000-0000-00000000000a'::uuid], '교수님 동의 결과는 관리자에게만');

-- 8. 서버 함수: 가져가기는 한 번만, 실패하면 다시
create temp table c1 as select * from public.claim_notifications(10);
select pg_temp.check((select count(*) from c1) = 1, '보낼 알림 가져가기');
select pg_temp.check((select count(*) from public.claim_notifications(10)) = 0, '가져간 알림은 다시 안 가져감');
select public.finish_notification((select id from c1), 1, 1, null);
select pg_temp.check((select done_at is not null and push_sent = 1 from public.notification_queue where id = (select id from c1)), '보낸 알림 완료 표시');
select pg_temp.check(public.notification_emails_today() = 1, '오늘 보낸 메일 수');

-- 9. 시험 알림은 1분에 한 번, 내 기기에만
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.notify_test();
select pg_temp.expect_error($$select public.notify_test()$$, '시험 알림 연달아 보내기');
reset role;
select pg_temp.check((select push and not mail from public.notification_recipients((select id from public.notification_queue where kind = 'test'))), '시험 알림은 푸시만');
select pg_temp.check(public.keepalive() = 'ok', '정리 작업');
\echo NOTIFY TESTS PASSED
