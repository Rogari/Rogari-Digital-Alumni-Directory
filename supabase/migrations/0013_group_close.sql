-- =====================================================================
-- 0013 소모임 닫기와 삭제 (2026-12-22)
-- - 모임장이나 관리자가 운영 중인 소모임을 닫을 수 있어요. 멤버는 지난 글을 계속 보지만 새로 쓰거나 가입하지 못해요.
-- - 닫은 소모임을 다시 여는 것은 관리자만 해요(admin_set_group_status).
-- - 글, 댓글, 사진, 일정까지 완전히 지우는 삭제는 관리자만, 닫거나 거절한 소모임에만 할 수 있어요.
-- 0011 뒤에, 새 화면을 배포하기 전에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

-- 닫은 소모임은 멤버, 모임장, 관리자에게만 보여요.
drop policy if exists groups_read on public.groups;
create policy groups_read on public.groups for select to authenticated
  using (public.is_approved() and (
    status = 'active' or created_by = auth.uid() or public.is_admin()
    or (status = 'closed' and (leader_id = auth.uid() or public.is_group_member(id)))
  ));

-- 상태는 관리자와 서버 함수(app.trusted)만 바꿔요. 나머지는 0001 과 같아요.
create or replace function public.guard_group_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.trusted', true) = 'on' or public.is_admin() or auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.created_by := auth.uid();
    new.leader_id := auth.uid();
  else
    new.status := old.status;
    if new.created_by is not null then new.created_by := old.created_by; end if;
    if new.leader_id is distinct from old.leader_id and new.leader_id is not null
       and not exists (select 1 from public.group_members gm
                        where gm.group_id = old.id and gm.member_id = new.leader_id and gm.active) then
      raise exception '모임장은 소모임 멤버에게만 넘길 수 있어요';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 닫은 소모임에는 글, 댓글, 일정, 참석 응답, 멤버를 새로 넣지 못해요. (관리자도 같아요)
-- ---------------------------------------------------------------------
create or replace function public.guard_closed_group() returns trigger
language plpgsql security definer set search_path = public as $$
declare gid bigint;
begin
  if tg_table_name = 'comments' then
    select group_id into gid from public.posts where id = new.post_id;
  elsif tg_table_name = 'event_rsvps' then
    select group_id into gid from public.events where id = new.event_id;
  else
    gid := new.group_id;
  end if;
  -- 닫기·삭제와 동시에 들어온 글이 끼어들지 못하게 소모임 줄을 잠그고 확인해요.
  if gid is not null and (select status from public.groups where id = gid for share) = 'closed' then
    raise exception '닫은 소모임이에요. 새로 쓰거나 가입할 수 없어요';
  end if;
  return new;
end $$;

drop trigger if exists posts_closed_group on public.posts;
create trigger posts_closed_group before insert on public.posts
  for each row execute function public.guard_closed_group();
drop trigger if exists comments_closed_group on public.comments;
create trigger comments_closed_group before insert on public.comments
  for each row execute function public.guard_closed_group();
drop trigger if exists events_closed_group on public.events;
create trigger events_closed_group before insert on public.events
  for each row execute function public.guard_closed_group();
drop trigger if exists event_rsvps_closed_group on public.event_rsvps;
create trigger event_rsvps_closed_group before insert or update on public.event_rsvps
  for each row execute function public.guard_closed_group();
drop trigger if exists group_members_closed_group on public.group_members;
create trigger group_members_closed_group before insert or update on public.group_members
  for each row execute function public.guard_closed_group();

-- ---------------------------------------------------------------------
-- 닫기 (모임장, 관리자). 답을 기다리던 초대와 가입 신청은 지우고, 멤버에게 알려요.
-- ---------------------------------------------------------------------
create or replace function public.close_group(p_group bigint)
returns void language plpgsql security definer set search_path = public as $$
declare g public.groups%rowtype;
begin
  select * into g from public.groups where id = p_group for update;
  if not public.is_approved() or not (public.is_admin() or coalesce(g.leader_id = auth.uid(), false)) then
    raise exception '모임장이나 관리자만 닫을 수 있어요';
  end if;
  if g.id is null or g.status <> 'active' then raise exception '운영 중인 소모임이 아니에요'; end if;

  delete from public.group_invites where group_id = p_group;
  delete from public.group_members where group_id = p_group and not active;
  perform set_config('app.trusted', 'on', true);
  update public.groups set status = 'closed' where id = p_group;
  perform set_config('app.trusted', 'off', true);

  if to_regprocedure('public.enqueue_notification(text, text, text, text, text, uuid, uuid)') is not null then
    execute 'select public.enqueue_notification($1, $2, $3, $4, $5)'
      using 'group', 'group:' || p_group, '[' || g.name || '] 소모임을 닫았어요',
            '지난 글은 계속 볼 수 있어요.', '#/groups/' || p_group;
  end if;
  perform public.log_admin('close_group', p_group::text, jsonb_build_object('name', g.name));
end $$;
revoke execute on function public.close_group(bigint) from public, anon;
grant execute on function public.close_group(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 삭제 (관리자). 화면은 먼저 admin_group_contents 로 무엇이 지워지는지 보여 주고,
-- 사진 파일을 저장소에서 지운 다음 admin_delete_group 을 불러요.
-- 글쓴이 폴더의 사진만 돌려줘요. (남의 사진 경로를 글에 적어 지우는 일을 막아요)
-- 글쓴이가 탈퇴했으면 폴더 주인을 알 수 없어서, 다른 글이 쓰지 않는 posts/ 사진만 넣어요.
-- ---------------------------------------------------------------------
create or replace function public.admin_group_contents(p_group bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  return jsonb_build_object(
    'posts', (select count(*) from public.posts where group_id = p_group),
    'comments', (select count(*) from public.comments c join public.posts p on p.id = c.post_id where p.group_id = p_group),
    'photos', (select count(*) from public.post_photos ph join public.posts p on p.id = ph.post_id where p.group_id = p_group),
    'events', (select count(*) from public.events where group_id = p_group),
    'members', (select count(*) from public.group_members where group_id = p_group and active),
    'paths', (
      select coalesce(jsonb_agg(distinct f.path), '[]'::jsonb)
        from public.posts p
        join public.post_photos ph on ph.post_id = p.id
        cross join lateral (values (ph.path), (ph.thumb_path)) f(path)
       where p.group_id = p_group
         and (f.path like 'posts/' || p.author_id::text || '/%'
              or (p.author_id is null and f.path like 'posts/%'
                  and not exists (select 1 from public.post_photos o join public.posts op on op.id = o.post_id
                                   where (o.path = f.path or o.thumb_path = f.path) and op.group_id is distinct from p_group)))
    ));
end $$;
revoke execute on function public.admin_group_contents(bigint) from public, anon;
grant execute on function public.admin_group_contents(bigint) to authenticated;

create or replace function public.admin_delete_group(p_group bigint)
returns void language plpgsql security definer set search_path = public as $$
declare g public.groups%rowtype;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into g from public.groups where id = p_group for update;
  if not found then raise exception '소모임을 찾지 못했어요'; end if;
  if g.status not in ('closed', 'rejected') then raise exception '먼저 소모임을 닫아 주세요'; end if;
  delete from public.groups where id = p_group;  -- 글, 댓글, 사진 목록, 일정, 멤버는 연쇄 삭제
  perform public.log_admin('delete_group', p_group::text, jsonb_build_object('name', g.name));
end $$;
revoke execute on function public.admin_delete_group(bigint) from public, anon;
grant execute on function public.admin_delete_group(bigint) to authenticated;
