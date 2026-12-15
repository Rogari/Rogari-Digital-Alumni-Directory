-- =====================================================================
-- 0004 알림 (휴대폰·PC 푸시, 이메일)
-- - 새 공지, 일정, 소모임 소식은 동문 모두에게 (소모임 글·일정은 그 소모임 멤버에게)
-- - 내 글에 달린 댓글, 가입 승인 결과는 본인에게
-- - 새 가입 신청, 신고, 교수님 동의 결과는 관리자에게만
-- 회원마다 종류별로 푸시와 이메일을 켜고 끌 수 있어요.
-- 일이 생기면 알림 대기열(notification_queue)에 한 줄 쌓이고, 서버 함수(send-notifications)가
-- 대기열을 비우며 보냅니다. 0001~0003 뒤에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

-- 알림 종류. 화면 src/lib/notify.ts 의 NOTIFY_TYPES 와 같아야 해요.
create or replace function public.notify_types() returns text[]
language sql immutable as $$
  select array['notice', 'event', 'group', 'comment', 'account', 'admin_signup', 'admin_report', 'admin_faculty']
$$;
-- 기본값: 푸시는 모두 켜짐(푸시는 기기에서 따로 허용해야 와요), 이메일은 계정·관리자 알림만.
create or replace function public.notify_default_push() returns text[]
language sql immutable as $$ select public.notify_types() $$;
create or replace function public.notify_default_email() returns text[]
language sql immutable as $$ select array['account', 'admin_signup', 'admin_report', 'admin_faculty'] $$;

-- ---------------------------------------------------------------------
-- 회원별 알림 설정. 행이 없으면 기본값을 씁니다.
-- ---------------------------------------------------------------------
create table if not exists public.notification_prefs (
  member_id        uuid primary key references public.members (id) on delete cascade,
  push_types       text[] not null default public.notify_default_push() check (push_types <@ public.notify_types()),
  email_types      text[] not null default public.notify_default_email() check (email_types <@ public.notify_types()),
  push_consent_at  timestamptz,   -- 푸시를 처음 켤 때 안내(푸시 서버 경유)를 보고 동의한 시각
  updated_at       timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;
drop policy if exists notify_prefs_self on public.notification_prefs;
create policy notify_prefs_self on public.notification_prefs for all to authenticated
  using (member_id = auth.uid()) with check (member_id = auth.uid() and public.is_approved());
revoke all on public.notification_prefs from anon;
grant select, insert, update on public.notification_prefs to authenticated;

-- ---------------------------------------------------------------------
-- 기기별 푸시 구독. 브라우저가 만든 주소와 암호화 키만 저장해요.
-- 회원은 자기 기기 목록만 보고, 저장·삭제는 아래 함수로만 해요.
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id          bigint generated always as identity primary key,
  member_id   uuid not null references public.members (id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  device      text check (device is null or char_length(device) <= 60),
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz
);
create index if not exists push_subscriptions_member on public.push_subscriptions (member_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subs_self on public.push_subscriptions;
create policy push_subs_self on public.push_subscriptions for select to authenticated using (member_id = auth.uid());
revoke all on public.push_subscriptions from anon, authenticated;
grant select (id, endpoint, device, created_at, last_ok_at) on public.push_subscriptions to authenticated;

-- 이 기기에서 알림 켜기. 같은 기기를 다른 계정이 쓰던 경우 새 계정으로 옮겨요. 한 사람당 기기 10대까지.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_device text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if not public.is_approved() then raise exception '승인된 회원만 알림을 켤 수 있어요'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and member_id <> uid;
  insert into public.push_subscriptions (member_id, endpoint, p256dh, auth, device)
  values (uid, p_endpoint, p_p256dh, p_auth, left(p_device, 60))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device;
  delete from public.push_subscriptions where id in (
    select id from public.push_subscriptions where member_id = uid order by created_at desc offset 10);
  insert into public.notification_prefs (member_id, push_consent_at) values (uid, now())
  on conflict (member_id) do update set push_consent_at = coalesce(public.notification_prefs.push_consent_at, now());
end $$;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

create or replace function public.remove_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and member_id = auth.uid();
$$;
grant execute on function public.remove_push_subscription(text) to authenticated;

-- ---------------------------------------------------------------------
-- 서버 설정값 (브라우저에서는 읽을 수 없어요. 아래 함수로 공개 키만 내보내요)
-- ---------------------------------------------------------------------
create table if not exists public.app_config (
  key    text primary key,
  value  text not null
);
alter table public.app_config enable row level security;
revoke all on public.app_config from anon, authenticated;

-- 푸시 공개 키(VAPID public key). 공개돼도 되는 값이에요. 개인 키는 Edge Function 비밀값에만 둬요.
create or replace function public.vapid_public_key() returns text
language sql stable security definer set search_path = public as $$
  select value from public.app_config where key = 'vapid_public_key';
$$;
revoke execute on function public.vapid_public_key() from public, anon;
grant execute on function public.vapid_public_key() to authenticated;

-- ---------------------------------------------------------------------
-- 알림 대기열. 회원은 읽거나 쓸 수 없고, 트리거와 서버 함수만 다뤄요. 30일 뒤 지워요.
-- audience: all | cohort:<기수> | group:<소모임 id> | member(target_id 한 명) | admins
-- ---------------------------------------------------------------------
create table if not exists public.notification_queue (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind = 'test' or kind = any (public.notify_types())),
  audience    text not null check (audience ~ '^(all|admins|member|cohort:[0-9]+|group:[0-9]+)$'),
  target_id   uuid,            -- audience = member 일 때 받는 사람
  actor_id    uuid,            -- 일을 만든 사람(본인에게는 보내지 않아요)
  title       text not null,
  body        text,
  url         text not null default '#/',
  created_at  timestamptz not null default now(),
  claimed_at  timestamptz,
  attempts    smallint not null default 0,
  done_at     timestamptz,
  push_sent   int not null default 0,
  email_sent  int not null default 0,
  error       text
);
create index if not exists notification_queue_open on public.notification_queue (id) where done_at is null;
alter table public.notification_queue enable row level security;
revoke all on public.notification_queue from anon, authenticated;

-- 대기열에 넣고 서버 함수를 깨워요. pg_net 이 없으면(로컬 시험 등) 깨우기만 건너뛰어요.
create or replace function public.kick_notifications() returns void
language plpgsql security definer set search_path = public as $$
declare u text;
begin
  select value into u from public.app_config where key = 'notify_function_url';
  if u is null or not exists (select 1 from pg_extension where extname = 'pg_net') then return; end if;
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := ''{"Content-Type":"application/json"}''::jsonb, timeout_milliseconds := 5000)' using u;
exception when others then
  raise warning '알림 함수 깨우기 실패: %', sqlerrm;
end $$;
revoke execute on function public.kick_notifications() from public, anon, authenticated;

create or replace function public.enqueue_notification(
  p_kind text, p_audience text, p_title text, p_body text, p_url text, p_target uuid default null, p_actor uuid default auth.uid()
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notification_queue (kind, audience, target_id, actor_id, title, body, url)
  values (p_kind, p_audience, p_target, p_actor, left(p_title, 80), left(p_body, 160), p_url);
  perform public.kick_notifications();
end $$;
revoke execute on function public.enqueue_notification(text, text, text, text, text, uuid, uuid) from public, anon, authenticated;

-- 받을 사람과 채널. 서버 함수가 서비스 키로만 불러요.
-- 관리자 알림은 지금 관리자인 사람에게만, 나머지는 승인된 회원에게만 가요(가입 결과는 본인에게).
create or replace function public.notification_recipients(p_queue bigint)
returns table (member_id uuid, email text, push boolean, mail boolean)
language sql stable security definer set search_path = public as $$
  with q as (select * from public.notification_queue where id = p_queue)
  select m.id,
         nullif(trim(m.email), ''),
         q.kind = 'test' or q.kind = any (coalesce(p.push_types, public.notify_default_push())),
         q.kind <> 'test' and nullif(trim(m.email), '') is not null
           and q.kind = any (coalesce(p.email_types, public.notify_default_email()))
    from q
    join public.members m on true
    left join public.notification_prefs p on p.member_id = m.id
   where m.id is distinct from q.actor_id
     and case
           when q.audience = 'member' then m.id = q.target_id
           when q.audience = 'admins' then m.status = 'approved' and m.role = 'admin'
           when q.audience = 'all' then m.status = 'approved'
           when q.audience like 'cohort:%' then m.status = 'approved' and m.cohort = split_part(q.audience, ':', 2)::smallint
           when q.audience like 'group:%' then m.status = 'approved' and exists (
             select 1 from public.group_members gm
              where gm.group_id = split_part(q.audience, ':', 2)::bigint and gm.member_id = m.id and gm.active)
           else false
         end;
$$;
revoke execute on function public.notification_recipients(bigint) from public, anon, authenticated;

-- 서버 함수가 보낼 알림을 가져가요. 두 번 보내지 않도록 가져간 표시를 남기고, 실패하면 5분 뒤 3번까지 다시 해요.
create or replace function public.claim_notifications(p_limit int default 10)
returns setof public.notification_queue
language sql security definer set search_path = public as $$
  update public.notification_queue q
     set claimed_at = now(), attempts = attempts + 1
   where q.id in (
     select id from public.notification_queue
      where done_at is null and attempts < 3 and created_at > now() - interval '2 days'
        and (claimed_at is null or claimed_at < now() - interval '5 minutes')
      order by id limit p_limit
      for update skip locked)
  returning q.*;
$$;
revoke execute on function public.claim_notifications(int) from public, anon, authenticated;

create or replace function public.finish_notification(p_queue bigint, p_push int, p_email int, p_error text)
returns void language sql security definer set search_path = public as $$
  update public.notification_queue
     set done_at = case when p_error is null or attempts >= 3 then now() end,
         push_sent = push_sent + coalesce(p_push, 0), email_sent = email_sent + coalesce(p_email, 0),
         error = left(p_error, 500)
   where id = p_queue;
$$;
revoke execute on function public.finish_notification(bigint, int, int, text) from public, anon, authenticated;

-- 최근 24시간 동안 보낸 알림 메일 수 (Gmail 하루 한도를 넘지 않도록)
create or replace function public.notification_emails_today() returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(email_sent), 0)::bigint from public.notification_queue where created_at > now() - interval '1 day';
$$;
revoke execute on function public.notification_emails_today() from public, anon, authenticated;

-- 내 기기로 시험 알림 보내기 (1분에 한 번)
create or replace function public.notify_test() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if not public.is_approved() then raise exception '승인된 회원만 쓸 수 있어요'; end if;
  if exists (select 1 from public.notification_queue
              where kind = 'test' and target_id = uid and created_at > now() - interval '1 minute') then
    raise exception '방금 보냈어요. 1분 뒤에 다시 눌러 주세요';
  end if;
  perform public.enqueue_notification('test', 'member', '알림이 잘 와요', '이 기기에서 동문 소식을 받을 수 있어요.', '#/me', uid, null);
end $$;
grant execute on function public.notify_test() to authenticated;

-- =====================================================================
-- 알림을 만드는 트리거
-- =====================================================================

-- 새 공지(전체), 소모임 새 글(그 소모임 멤버)
create or replace function public.notify_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare gname text;
begin
  if new.hidden then return new; end if;
  if new.group_id is null and new.board = 'notice' then
    perform public.enqueue_notification('notice', 'all', '새 공지', new.title, '#/posts/' || new.id);
  elsif new.group_id is not null then
    select name into gname from public.groups where id = new.group_id;
    perform public.enqueue_notification('group', 'group:' || new.group_id, '[' || coalesce(gname, '소모임') || '] 새 글', new.title, '#/posts/' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists posts_notify on public.posts;
create trigger posts_notify after insert on public.posts for each row execute function public.notify_post();

-- 새 일정 (전체 / 기수 / 소모임 대상에 맞춰)
create or replace function public.notify_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  aud text := case when new.group_id is not null then 'group:' || new.group_id
                   when new.cohort is not null then 'cohort:' || new.cohort else 'all' end;
  label text := case when new.group_id is not null then '소모임 새 일정'
                     when new.cohort is not null then new.cohort || '기 새 일정' else '새 일정' end;
begin
  perform public.enqueue_notification('event', aud, label,
    to_char(new.starts_at at time zone 'Asia/Seoul', 'MM/DD HH24:MI') || ' ' || new.title, '#/events/' || new.id);
  return new;
end $$;
drop trigger if exists events_notify on public.events;
create trigger events_notify after insert on public.events for each row execute function public.notify_event();

-- 새 소모임이 열리면 동문 모두에게
create or replace function public.notify_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'active' and old.status = 'pending' then
    perform public.enqueue_notification('group', 'all', '새 소모임이 열렸어요', new.name, '#/groups/' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists groups_notify on public.groups;
create trigger groups_notify after update of status on public.groups for each row execute function public.notify_group();

-- 내 글에 새 댓글
create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.posts%rowtype;
begin
  select * into p from public.posts where id = new.post_id;
  if p.author_id is not null and p.author_id is distinct from new.author_id then
    perform public.enqueue_notification('comment', 'member', '내 글에 새 댓글', p.title, '#/posts/' || p.id, p.author_id, new.author_id);
  end if;
  return new;
end $$;
drop trigger if exists comments_notify on public.comments;
create trigger comments_notify after insert on public.comments for each row execute function public.notify_comment();

-- 회원: 관리자가 승인·거절하면 본인에게, 명단에 없는 사람이 승인 요청을 남기면 관리자에게
create or replace function public.notify_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and auth.uid() is distinct from new.id then
    if new.status = 'approved' and old.status in ('pending', 'rejected') then
      perform public.enqueue_notification('account', 'member', '가입이 승인됐어요',
        '이제 동문 명부, 게시판, 일정을 볼 수 있어요.', '#/', new.id);
    elsif new.status = 'rejected' and old.status = 'pending' then
      perform public.enqueue_notification('account', 'member', '가입 요청이 승인되지 않았어요',
        '궁금한 점은 운영진에게 문의해 주세요.', '#/', new.id);
    end if;
  end if;
  if new.status = 'pending' and nullif(trim(new.request_note), '') is not null
     and new.request_note is distinct from old.request_note then
    perform public.enqueue_notification('admin_signup', 'admins', '새 가입 신청',
      coalesce(nullif(new.name, ''), '이름 없음') || coalesce(' · ' || new.cohort || '기', ''), '#/admin', null, new.id);
  end if;
  return new;
end $$;
drop trigger if exists members_notify on public.members;
create trigger members_notify after update on public.members for each row execute function public.notify_member();

-- 새 신고 (관리자에게)
create or replace function public.notify_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.enqueue_notification('admin_report', 'admins', '새 신고 (' || case new.target_type when 'post' then '글' else '댓글' end || ')',
    new.reason, '#/admin', null, new.reporter_id);
  return new;
end $$;
drop trigger if exists reports_notify on public.reports;
create trigger reports_notify after insert on public.reports for each row execute function public.notify_report();

-- 교수님 동의 결과 (관리자에게)
create or replace function public.notify_faculty() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.consent_status is distinct from old.consent_status and new.consent_status in ('agreed', 'declined', 'withdrawn') then
    perform public.enqueue_notification('admin_faculty', 'admins', '교수님 동의 결과',
      new.name || ' 교수님이 프로필 게시에 ' ||
      case new.consent_status when 'agreed' then '동의하셨어요' when 'declined' then '동의하지 않으셨어요' else '동의를 철회하셨어요' end,
      '#/admin', null, null);
  end if;
  return new;
end $$;
drop trigger if exists faculty_notify on public.faculty;
create trigger faculty_notify after update of consent_status on public.faculty for each row execute function public.notify_faculty();

-- 정리 작업에 알림 대기열 정리를 더해요(30일 보관). 남은 알림이 있으면 서버 함수를 한 번 더 깨워요.
create or replace function public.keepalive() returns text
language plpgsql security definer set search_path = public as $$
begin
  delete from public.member_history h
   where (h.changed_at < now() - interval '30 days'
          and not exists (select 1 from public.members m where m.id = h.member_id))
      or h.changed_at < now() - interval '1 year';
  delete from public.verification_codes where created_at < now() - interval '1 day';
  delete from public.admin_logs where action = 'invite_fail' and created_at < now() - interval '1 day';
  delete from public.notification_queue where created_at < now() - interval '30 days';
  if exists (select 1 from public.notification_queue where done_at is null and attempts < 3 and created_at > now() - interval '2 days') then
    perform public.kick_notifications();
  end if;
  return 'ok';
end $$;
grant execute on function public.keepalive() to anon;

-- 관리자 사용량 화면에 오늘 보낸 알림 수를 더해요.
drop function if exists public.admin_usage();
create or replace function public.admin_usage()
returns table (db_bytes bigint, storage_bytes bigint, member_count bigint, pending_count bigint, open_reports bigint,
               push_devices bigint, emails_today bigint)
language plpgsql security definer set search_path = public, storage as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  return query select
    pg_database_size(current_database())::bigint,
    coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o where o.bucket_id = 'photos'), 0)::bigint,
    (select count(*) from public.members where status = 'approved'),
    (select count(*) from public.members where status = 'pending'),
    (select count(*) from public.reports where status = 'open'),
    (select count(*) from public.push_subscriptions),
    public.notification_emails_today();
end $$;
grant execute on function public.admin_usage() to authenticated;

-- 서버 함수 주소. 비밀이 아니에요(브라우저 화면 코드에도 같은 주소가 들어 있어요).
-- 다른 Supabase 프로젝트로 옮기면 주소의 프로젝트 ID 를 바꿔 주세요.
insert into public.app_config (key, value)
values ('notify_function_url', 'https://hwkluktgaxnlwijfqfqh.supabase.co/functions/v1/send-notifications')
on conflict (key) do nothing;

-- 서버 함수를 깨우는 데 쓰는 확장(무료). Supabase 에서는 이 줄로 켜져요.
do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net 을 켜지 못했어요(로컬 시험이면 괜찮아요): %', sqlerrm;
end $$;
