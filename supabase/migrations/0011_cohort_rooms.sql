-- =====================================================================
-- 0011 기수 방 (2026-12-22)
-- - 글에 기수(posts.cohort)를 적으면 그 기수를 다닌 승인 회원과 관리자만 볼 수 있어요. 댓글과 사진도 함께 따라가요.
-- - 방에 들어가는 절차는 없어요. 과정(enrollments)에 있는 기수의 방이 바로 열려요. 석사 2기·박사 4기면 두 방 모두예요.
-- - 기수 일정도 그 기수와 관리자만 볼 수 있어요. 참석 응답도 함께 따라가요. (예전에는 모든 회원의 모임 일정에 보였어요)
-- - 새 글 알림은 그 기수에게만 가요(알림 종류는 소모임과 같은 'group').
-- - 글 사진 파일은 그 글을 볼 수 있는 사람만 열 수 있어요. (예전에는 승인 회원이면 소모임 사진 파일도 열 수 있었어요)
-- - 글쓴이가 이미 올린 글을 다른 기수 방이나 소모임으로 옮기지 못해요.
-- 0010 뒤에, 새 화면을 배포하기 전에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

alter table public.posts add column if not exists cohort smallint check (cohort between 1 and 99);
alter table public.posts drop constraint if exists posts_one_room;
alter table public.posts add constraint posts_one_room check (group_id is null or cohort is null);
create index if not exists posts_cohort on public.posts (cohort, pinned desc, created_at desc) where cohort is not null;
create index if not exists post_photos_path on public.post_photos (path);
create index if not exists post_photos_thumb_path on public.post_photos (thumb_path);

-- ---------------------------------------------------------------------
-- 글 읽기·쓰기
-- ---------------------------------------------------------------------
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select to authenticated
  using (
    public.is_approved()
    and (not hidden or author_id = auth.uid() or public.is_admin())
    and (group_id is null or public.is_group_member(group_id) or public.is_admin())
    and (cohort is null or public.in_my_cohort(cohort) or public.is_admin())
  );
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (
    public.is_approved() and author_id = auth.uid()
    and (group_id is null or public.is_group_member(group_id))
    and (cohort is null or public.in_my_cohort(cohort))
  );

-- 일정 읽기: 기수 일정은 그 기수와 관리자만
drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated
  using (
    public.is_approved()
    and (group_id is null or public.is_group_member(group_id) or public.is_admin())
    and (cohort is null or public.in_my_cohort(cohort) or public.is_admin())
  );

create or replace function public.guard_post_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.board = 'notice' and new.group_id is null then
      raise exception '공지는 관리자만 쓸 수 있어요';
    end if;
    if new.pinned and not (new.group_id is not null and public.is_group_leader(new.group_id)) then
      new.pinned := false;
    end if;
    new.hidden := false;
    new.author_id := auth.uid();
  else
    if new.author_id is not null then new.author_id := old.author_id; end if;
    new.hidden := old.hidden;
    new.cohort := old.cohort;
    new.group_id := old.group_id;
    if new.pinned is distinct from old.pinned and not (old.group_id is not null and public.is_group_leader(old.group_id)) then
      new.pinned := old.pinned;
    end if;
    if new.board = 'notice' and old.board <> 'notice' and new.group_id is null then
      raise exception '공지는 관리자만 쓸 수 있어요';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 사진 파일: posts/ 폴더는 올린 사람, 관리자, 그 글을 볼 수 있는 사람만 열어요.
-- 글쓴이 폴더의 사진만 해당돼요. (남의 사진 경로를 자기 글에 적어 여는 일을 막아요)
-- ---------------------------------------------------------------------
create or replace function public.can_view_post_photo(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.post_photos ph
      join public.posts p on p.id = ph.post_id
     where (ph.path = p_name or ph.thumb_path = p_name)
       and p_name like 'posts/' || p.author_id::text || '/%'
       and not p.hidden
       and (p.group_id is null or public.is_group_member(p.group_id))
       and (p.cohort is null or public.in_my_cohort(p.cohort)));
$$;
revoke execute on function public.can_view_post_photo(text) from public, anon;
grant execute on function public.can_view_post_photo(text) to authenticated;

drop policy if exists photos_obj_read on storage.objects;
create policy photos_obj_read on storage.objects for select to authenticated
  using (
    bucket_id = 'photos' and (
      (storage.foldername(name))[2] = auth.uid()::text and (storage.foldername(name))[1] is distinct from 'import'
      or public.is_admin()
      or public.is_approved() and case (storage.foldername(name))[1]
           when 'import' then public.owns_import_photo(name) or public.can_view_preview_photo(name)
           when 'posts' then public.can_view_post_photo(name)
           else true
         end
    )
  );

-- ---------------------------------------------------------------------
-- 알림: 기수 방 새 글은 그 기수에게만. 기수 방의 공지도 전체 공지로 나가지 않아요.
-- ---------------------------------------------------------------------
create or replace function public.notify_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare gname text;
begin
  if new.hidden then return new; end if;
  if new.cohort is not null then
    perform public.enqueue_notification('group', 'cohort:' || new.cohort, '[' || new.cohort || '기 방] 새 글', new.title, '#/posts/' || new.id);
  elsif new.group_id is not null then
    select name into gname from public.groups where id = new.group_id;
    perform public.enqueue_notification('group', 'group:' || new.group_id, '[' || coalesce(gname, '소모임') || '] 새 글', new.title, '#/posts/' || new.id);
  elsif new.board = 'notice' then
    perform public.enqueue_notification('notice', 'all', '새 공지', new.title, '#/posts/' || new.id);
  end if;
  return new;
end $$;
