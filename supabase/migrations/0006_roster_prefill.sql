-- =====================================================================
-- 0006 기수별 자기소개 자료에서 가져온 내용 (가입 전 보관)
-- - 관리자가 자기소개 PPT에서 정리한 내용을 명단(roster) 한 줄마다 보관합니다.
-- - 가입하지 않은 사람의 자료는 관리자 말고는 아무도 못 봅니다.
-- - 본인이 가입해 승인되면 자기 것만 보고, 선택 동의 후 프로필로 가져오거나 지웁니다.
-- - 사진은 photos/import/… 에 두고, 관리자와 본인만 읽을 수 있습니다.
-- 0001~0005 뒤에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

create table if not exists public.roster_prefill (
  roster_id    bigint primary key references public.roster (id) on delete cascade,
  source       text not null,               -- 예: '3기 자기소개 PPT, 슬라이드 4'
  student_id   text,
  program      text,                        -- 재직자 석사과정, 박사과정 …
  phone        text,
  company      text,
  title        text,
  advisor      text,                        -- 지도교수 (참고용, 프로필로 옮기지 않음)
  lab          text,
  career       text check (career is null or char_length(career) <= 4000),
  bio          text check (bio is null or char_length(bio) <= 4000),
  links        jsonb not null default '[]'::jsonb,
  photo_path   text check (photo_path is null or photo_path like 'import/%'),
  imported_at  timestamptz not null default now()
);

alter table public.roster_prefill enable row level security;
drop policy if exists roster_prefill_admin on public.roster_prefill;
create policy roster_prefill_admin on public.roster_prefill for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.roster_prefill from anon;
grant select, insert, update, delete on public.roster_prefill to authenticated;

-- 본인 것만: 승인된 회원이 자기 명단 줄에 딸린 자료를 봅니다.
create or replace function public.my_prefill()
returns setof public.roster_prefill
language sql stable security definer set search_path = public as $$
  select pf.* from public.roster_prefill pf
  join public.roster r on r.id = pf.roster_id
  join public.members m on m.id = r.claimed_by
  where r.claimed_by = auth.uid() and m.status = 'approved';
$$;
revoke execute on function public.my_prefill() from public, anon;
grant execute on function public.my_prefill() to authenticated;

-- 다 가져왔거나 쓰지 않겠다고 하면 보관 자료를 지웁니다. (사진 파일은 화면이 먼저 지웁니다)
create or replace function public.discard_my_prefill(p_used boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select pf.roster_id into rid from public.roster_prefill pf
    join public.roster r on r.id = pf.roster_id
   where r.claimed_by = auth.uid();
  if rid is null then return; end if;
  delete from public.roster_prefill where roster_id = rid;
  insert into public.admin_logs (actor_id, action, target)
  values (auth.uid(), case when p_used then 'prefill_applied' else 'prefill_discarded' end, rid::text);
end $$;
revoke execute on function public.discard_my_prefill(boolean) from public, anon;
grant execute on function public.discard_my_prefill(boolean) to authenticated;

-- 가져온 사진이 내 것인지
create or replace function public.owns_import_photo(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.roster_prefill pf join public.roster r on r.id = pf.roster_id
     where pf.photo_path = p_name and r.claimed_by = auth.uid()
  );
$$;
revoke execute on function public.owns_import_photo(text) from public, anon;
grant execute on function public.owns_import_photo(text) to authenticated;

-- 사진 읽기: import 폴더는 관리자와 본인만. 나머지는 기존 규칙 그대로.
drop policy if exists photos_obj_read on storage.objects;
create policy photos_obj_read on storage.objects for select to authenticated
  using (
    bucket_id = 'photos' and (
      ((storage.foldername(name))[1] is distinct from 'import'
        and (public.is_approved() or (storage.foldername(name))[2] = auth.uid()::text))
      or ((storage.foldername(name))[1] = 'import' and (public.is_admin() or public.owns_import_photo(name)))
    )
  );

-- 사진 지우기: 본인은 자기 import 사진도 지울 수 있어요.
drop policy if exists photos_obj_delete on storage.objects;
create policy photos_obj_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'photos' and (
      (storage.foldername(name))[2] = auth.uid()::text
      or public.is_admin()
      or ((storage.foldername(name))[1] = 'import' and public.owns_import_photo(name))
    )
  );

-- 처리방침에 정리본 안내를 더했으므로 버전을 올립니다. 화면 src/lib/legal.ts 의 TERMS_VERSION 과 같아야 해요.
-- 기존 회원은 다음 접속 때 한 번 다시 동의해요.
create or replace function public.current_terms_version() returns text
language sql immutable as $$ select '2026-12-15.2'::text $$;
