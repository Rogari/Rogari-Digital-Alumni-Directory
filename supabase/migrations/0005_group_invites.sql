-- =====================================================================
-- 소모임 초대, 가입 신청 승인·거절, 소모임 일정 관리
-- 0001_init.sql 뒤에 실행하세요. 0004_notifications.sql(알림)이 있으면
-- 알림을 보내고, 없으면 알림 없이 동작합니다. 여러 번 실행해도 됩니다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 초대: 모임장이 동문을 부르고, 받은 사람이 수락하면 바로 멤버가 됩니다.
-- 표에 직접 쓰지 않고 아래 함수로만 만듭니다.
-- ---------------------------------------------------------------------
create table if not exists public.group_invites (
  group_id    bigint not null references public.groups (id) on delete cascade,
  member_id   uuid not null references public.members (id) on delete cascade,
  invited_by  uuid references public.members (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (group_id, member_id)
);
create index if not exists group_invites_member on public.group_invites (member_id);
alter table public.group_invites enable row level security;
revoke all on public.group_invites from anon;

drop policy if exists gi_read on public.group_invites;
create policy gi_read on public.group_invites for select to authenticated
  using (member_id = auth.uid() or public.is_group_leader(group_id) or public.is_admin());
drop policy if exists gi_delete on public.group_invites;
create policy gi_delete on public.group_invites for delete to authenticated
  using (member_id = auth.uid() or public.is_group_leader(group_id) or public.is_admin());

-- ---------------------------------------------------------------------
-- 알림 연결: 0004_notifications.sql 의 enqueue_notification 이 있을 때만 보냅니다.
-- 종류는 'group'(소모임 소식), 받는 사람은 한 명(member).
-- ---------------------------------------------------------------------
create or replace function public.group_notify_member(p_target uuid, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_target is null or p_target = auth.uid() then return; end if;
  if to_regprocedure('public.enqueue_notification(text, text, text, text, text, uuid, uuid)') is null then return; end if;
  execute 'select public.enqueue_notification($1, $2, $3, $4, $5, $6)'
    using 'group', 'member', p_title, p_body, p_url, p_target;
end $$;
revoke execute on function public.group_notify_member(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.group_name(gid bigint) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select name from public.groups where id = gid), '소모임');
$$;
revoke execute on function public.group_name(bigint) from public, anon, authenticated;

-- 모임장이 초대
create or replace function public.invite_to_group(p_group bigint, p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g public.groups%rowtype;
begin
  select * into g from public.groups where id = p_group;
  if not found or g.status <> 'active' then raise exception '운영 중인 소모임이 아니에요'; end if;
  if not public.is_approved() or not (g.leader_id = auth.uid() or public.is_admin()) then
    raise exception '모임장만 초대할 수 있어요';
  end if;
  if not exists (select 1 from public.members where id = p_member and status = 'approved') then
    raise exception '초대할 수 없는 회원이에요';
  end if;
  if exists (select 1 from public.group_members where group_id = p_group and member_id = p_member and active) then
    raise exception '이미 소모임 멤버예요';
  end if;
  -- 이미 가입 신청한 사람이면 초대 대신 바로 승인합니다.
  if exists (select 1 from public.group_members where group_id = p_group and member_id = p_member and not active) then
    perform public.decide_group_join(p_group, p_member, true);
    return;
  end if;
  insert into public.group_invites (group_id, member_id, invited_by) values (p_group, p_member, auth.uid())
  on conflict (group_id, member_id) do nothing;
  if found then
    perform public.group_notify_member(p_member, '[' || g.name || '] 소모임 초대', '모임장이 초대했어요. 수락하면 바로 멤버가 돼요.', '#/groups/' || p_group);
  end if;
end $$;
revoke execute on function public.invite_to_group(bigint, uuid) from public, anon;
grant execute on function public.invite_to_group(bigint, uuid) to authenticated;

-- 초대받은 사람이 수락 또는 거절
create or replace function public.respond_group_invite(p_group bigint, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare inv public.group_invites%rowtype;
begin
  delete from public.group_invites where group_id = p_group and member_id = auth.uid() returning * into inv;
  if not found then raise exception '받은 초대가 없어요'; end if;
  if not p_accept then return; end if;
  if not public.is_approved() or not exists (select 1 from public.groups where id = p_group and status = 'active') then
    raise exception '지금은 가입할 수 없어요';
  end if;
  -- 모임장 알림은 아래 group_members_notify 트리거가 보냅니다.
  insert into public.group_members (group_id, member_id, active) values (p_group, auth.uid(), true)
  on conflict (group_id, member_id) do update set active = true;
end $$;
revoke execute on function public.respond_group_invite(bigint, boolean) from public, anon;
grant execute on function public.respond_group_invite(bigint, boolean) to authenticated;

-- 모임장이 가입 신청을 승인 또는 거절
create or replace function public.decide_group_join(p_group bigint, p_member uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_group_leader(p_group) or public.is_admin()) then raise exception '모임장만 승인할 수 있어요'; end if;
  if p_approve then
    update public.group_members set active = true where group_id = p_group and member_id = p_member and not active;
  else
    delete from public.group_members where group_id = p_group and member_id = p_member and not active;
  end if;
  if not found then raise exception '대기 중인 가입 신청이 없어요'; end if;
  delete from public.group_invites where group_id = p_group and member_id = p_member;
  perform public.group_notify_member(p_member, '[' || public.group_name(p_group) || '] 가입 ' || case when p_approve then '승인' else '거절' end,
    case when p_approve then '이제 소모임 게시판과 일정을 볼 수 있어요.' else '이번에는 가입이 어려워요.' end, '#/groups/' || p_group);
end $$;
revoke execute on function public.decide_group_join(bigint, uuid, boolean) from public, anon;
grant execute on function public.decide_group_join(bigint, uuid, boolean) to authenticated;

-- 승인은 이제 함수로만 합니다. (예전 정책은 모임장이 행의 member_id 까지 바꿀 수 있었어요.)
drop policy if exists gm_leader_update on public.group_members;

-- 가입 신청이 들어오면 모임장에게 알림
create or replace function public.notify_group_join() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  select name into who from public.members where id = new.member_id;
  perform public.group_notify_member((select leader_id from public.groups where id = new.group_id),
    '[' || public.group_name(new.group_id) || '] ' || case when new.active then '새 멤버' else '가입 신청' end,
    coalesce(who, '동문') || case when new.active then '님이 가입했어요.' else '님이 가입을 신청했어요.' end,
    '#/groups/' || new.group_id);
  return null;
end $$;
drop trigger if exists group_members_notify on public.group_members;
create trigger group_members_notify after insert on public.group_members
  for each row when (new.member_id = auth.uid()) execute function public.notify_group_join();

-- 직접 가입하거나 신청한 사람에게 남은 초대는 지웁니다.
create or replace function public.clear_group_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.active then delete from public.group_invites where group_id = new.group_id and member_id = new.member_id; end if;
  return null;
end $$;
drop trigger if exists group_members_clear_invite on public.group_members;
create trigger group_members_clear_invite after insert or update of active on public.group_members
  for each row execute function public.clear_group_invite();

-- ---------------------------------------------------------------------
-- 소모임 일정: 모임장이 바뀌어도 지금 모임장이 고치고 지울 수 있습니다.
-- ---------------------------------------------------------------------
drop policy if exists events_update on public.events;
create policy events_update on public.events for update to authenticated
  using (created_by = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_leader(group_id)))
  with check (
    public.is_admin()
    or (group_id is null and created_by = auth.uid() and cohort is not null and cohort = public.my_cohort())
    or (group_id is not null and public.is_group_leader(group_id))
  );
drop policy if exists events_delete on public.events;
create policy events_delete on public.events for delete to authenticated
  using (created_by = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_leader(group_id)));
