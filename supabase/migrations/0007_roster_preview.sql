-- =====================================================================
-- 0007 가입 전 동문 미리 보기 (이름·사진만)
-- - 명단에 있지만 아직 가입하지 않은 동문의 이름, 기수, 사진만 같은 기수 승인 회원에게 보여 줍니다.
-- - 전화, 회사, 이력 같은 나머지 정리본 내용은 지금처럼 관리자와 본인만 봅니다.
-- - 본인이나 누가 요청하면 관리자가 명단에서 '숨김'으로 바꿔 바로 안 보이게 합니다.
-- - 본인이 가입하면 미리 보기에서 빠지고, 그때부터는 본인 프로필과 공개 설정을 따릅니다.
-- 0006 뒤에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================

alter table public.roster add column if not exists preview_hidden boolean not null default false;

-- 보는 범위: 같은 기수만. 모든 기수에게 보이려면 아래 두 함수의 "r.cohort = public.my_cohort()" 줄을 지우세요.
create or replace function public.roster_preview()
returns table (roster_id bigint, name text, cohort smallint, photo_path text)
language sql stable security definer set search_path = public as $$
  select r.id, r.name, r.cohort, pf.photo_path
    from public.roster r
    left join public.roster_prefill pf on pf.roster_id = r.id
   where public.is_approved()
     and r.claimed_by is null
     and not r.preview_hidden
     and r.cohort = public.my_cohort()
   order by r.cohort, r.name;
$$;
revoke execute on function public.roster_preview() from public, anon;
grant execute on function public.roster_preview() to authenticated;

create or replace function public.can_view_preview_photo(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_approved() and exists (
    select 1 from public.roster_prefill pf join public.roster r on r.id = pf.roster_id
     where pf.photo_path = p_name
       and r.claimed_by is null
       and not r.preview_hidden
       and r.cohort = public.my_cohort()
  );
$$;
revoke execute on function public.can_view_preview_photo(text) from public, anon;
grant execute on function public.can_view_preview_photo(text) to authenticated;

-- 사진 읽기: import 폴더는 관리자, 본인, 그리고 위 미리 보기 범위의 회원.
drop policy if exists photos_obj_read on storage.objects;
create policy photos_obj_read on storage.objects for select to authenticated
  using (
    bucket_id = 'photos' and (
      ((storage.foldername(name))[1] is distinct from 'import'
        and (public.is_approved() or (storage.foldername(name))[2] = auth.uid()::text))
      or ((storage.foldername(name))[1] = 'import'
        and (public.is_admin() or public.owns_import_photo(name) or public.can_view_preview_photo(name)))
    )
  );

-- 처리방침에 미리 보기 안내를 더했으므로 버전을 올립니다. src/lib/legal.ts 의 TERMS_VERSION 과 같아야 해요.
create or replace function public.current_terms_version() returns text
language sql immutable as $$ select '2026-12-16.1'::text $$;
