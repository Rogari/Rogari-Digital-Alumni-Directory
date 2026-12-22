-- =====================================================================
-- 0010 점검에서 찾은 오류 고치기 (2026-12-22)
-- - 회원이 탈퇴해도 명단의 석사·박사 과정은 남겨요. (예전에는 회원과 함께 지워졌어요)
-- - 신고로 숨긴 글과 댓글을 관리자가 다시 보이게 할 수 있어요.
-- - 모임장이 소모임 글을 지우면 첨부 사진 파일도 함께 지울 수 있어요.
-- 0009 뒤에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 탈퇴: 명단에 붙은 과정은 회원 연결만 끊고 남겨요. 명단 없는 회원의 과정은 회원과 함께 지워져요.
-- ---------------------------------------------------------------------
create or replace function public.keep_roster_enrollments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.enrollments set member_id = null where member_id = old.id and roster_id is not null;
  return old;
end $$;
drop trigger if exists members_keep_enrollments on public.members;
create trigger members_keep_enrollments before delete on public.members
  for each row execute function public.keep_roster_enrollments();

-- 이미 탈퇴로 과정이 모두 지워진 명단 줄 채우기. 석사·박사를 알 수 없는 줄은 관리자 화면에 '확인 필요'로 보여요.
insert into public.enrollments (roster_id, member_id, cohort, degree, student_id, note)
select r.id, m.id, r.cohort,
       case when pf.program like '%박사%' or pf.student_id ~ '^[0-9]{4}65' then 'phd'::public.degree else 'master' end,
       case when pf.student_id ~ '^20[0-9]{2}6[15]' then pf.student_id end,
       '탈퇴로 지워진 과정을 다시 채움, 석사·박사와 다른 기수 확인 필요'
  from public.roster r
  left join public.roster_prefill pf on pf.roster_id = r.id
  left join public.members m on m.id = r.claimed_by
 where not exists (select 1 from public.enrollments e where e.roster_id = r.id);

-- ---------------------------------------------------------------------
-- 숨긴 글·댓글 다시 보이기 (관리자)
-- ---------------------------------------------------------------------
create or replace function public.admin_unhide(p_type text, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_type = 'post' then
    update public.posts set hidden = false where id = p_id and hidden;
  elsif p_type = 'comment' then
    update public.comments set hidden = false where id = p_id and hidden;
  else
    raise exception '글이나 댓글만 다시 보이게 할 수 있어요';
  end if;
  if not found then raise exception '숨긴 내용을 찾지 못했어요'; end if;
  perform public.log_admin('unhide_content', p_type || ':' || p_id, '{}'::jsonb);
end $$;
revoke execute on function public.admin_unhide(text, bigint) from public, anon;
grant execute on function public.admin_unhide(text, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 모임장이 자기 소모임 글을 지울 때 그 글의 사진 파일도 지울 수 있게 해요.
-- 글쓴이 폴더의 사진만 해당돼요. (남의 사진 경로를 글에 적어 지우는 일을 막아요)
-- ---------------------------------------------------------------------
create or replace function public.leads_photo_post(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.post_photos ph
      join public.posts p on p.id = ph.post_id
      join public.groups g on g.id = p.group_id
     where (ph.path = p_name or ph.thumb_path = p_name)
       and g.leader_id = auth.uid()
       and p_name like 'posts/' || p.author_id::text || '/%');
$$;
revoke execute on function public.leads_photo_post(text) from public, anon;
grant execute on function public.leads_photo_post(text) to authenticated;

drop policy if exists photos_obj_delete_leader on storage.objects;
create policy photos_obj_delete_leader on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_approved() and public.leads_photo_post(name));
