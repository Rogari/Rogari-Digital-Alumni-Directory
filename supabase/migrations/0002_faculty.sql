-- =====================================================================
-- 교수진 프로필. 교수님은 로그인하지 않고, 관리자가 등록·수정합니다.
-- 승인된 동문만 볼 수 있어요. SQL Editor 에 붙여 넣고 한 번 실행하세요.
-- =====================================================================

create table if not exists public.faculty (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(trim(name)) between 1 and 40),
  position    text,                                  -- 직위 (교수, 부교수, 겸임교수 …)
  lab         text,                                  -- 연구실
  fields      text[] not null default '{}',          -- 연구 분야
  bio         text check (bio is null or char_length(bio) <= 2000),
  email       text,
  homepage    text check (homepage is null or homepage ~* '^https?://'),
  photo_path  text,
  sort_order  int not null default 100,             -- 작을수록 앞에
  created_by  uuid references public.members (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists faculty_touch on public.faculty;
create trigger faculty_touch before update on public.faculty
  for each row execute function public.touch_updated_at();

alter table public.faculty enable row level security;

drop policy if exists faculty_read on public.faculty;
create policy faculty_read on public.faculty for select to authenticated using (public.is_approved());
drop policy if exists faculty_admin_insert on public.faculty;
create policy faculty_admin_insert on public.faculty for insert to authenticated with check (public.is_admin());
drop policy if exists faculty_admin_update on public.faculty;
create policy faculty_admin_update on public.faculty for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists faculty_admin_delete on public.faculty;
create policy faculty_admin_delete on public.faculty for delete to authenticated using (public.is_admin());

revoke all on public.faculty from anon;
grant select, insert, update, delete on public.faculty to authenticated;

-- 교수진 사진은 photos/faculty/<관리자 id>/… 에 관리자만 올립니다. 읽기는 기존 규칙(승인된 회원)을 따릅니다.
drop policy if exists photos_obj_insert on storage.objects;
create policy photos_obj_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(name))[2] = auth.uid()::text
    and (
      (storage.foldername(name))[1] = 'profiles'
      or ((storage.foldername(name))[1] = 'posts' and public.is_approved())
      or ((storage.foldername(name))[1] = 'faculty' and public.is_admin())
    )
  );
