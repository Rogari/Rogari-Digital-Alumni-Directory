-- =====================================================================
-- 0008 동문 카드에 공개 범위 표시 (디자인 개선안 결정 7B)
-- - 명부 보기(directory)에 항목별 공개 범위 열을 뒤에 붙여요.
-- - 공개 범위는 그 값이 보는 사람에게 보일 때만 알려 줘요. 숨긴 항목은 값도 범위도 null이에요.
-- - 기존 열과 공개 규칙은 그대로예요.
-- 0007 뒤에 SQL Editor 에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- =====================================================================
create or replace view public.directory
with (security_barrier = true) as
select
  m.id, m.name, m.cohort, m.photo_path, m.fields, m.mentor, m.role, m.last_confirmed_at, m.updated_at,
  case when m.id = auth.uid() or p.company = 'all' or (p.company = 'cohort' and m.cohort = public.my_cohort()) then m.company end as company,
  case when m.id = auth.uid() or p.title   = 'all' or (p.title   = 'cohort' and m.cohort = public.my_cohort()) then m.title end as title,
  case when m.id = auth.uid() or p.bio     = 'all' or (p.bio     = 'cohort' and m.cohort = public.my_cohort()) then m.bio end as bio,
  case when m.id = auth.uid() or p.links   = 'all' or (p.links   = 'cohort' and m.cohort = public.my_cohort()) then m.links end as links,
  case when m.id = auth.uid() or p.email   = 'all' or (p.email   = 'cohort' and m.cohort = public.my_cohort()) then m.email end as email,
  case when m.id = auth.uid() or p.phone   = 'all' or (p.phone   = 'cohort' and m.cohort = public.my_cohort()) then m.phone end as phone,
  case when m.id = auth.uid() or p.company = 'all' or (p.company = 'cohort' and m.cohort = public.my_cohort()) then p.company end as company_scope,
  case when m.id = auth.uid() or p.email   = 'all' or (p.email   = 'cohort' and m.cohort = public.my_cohort()) then p.email end as email_scope,
  case when m.id = auth.uid() or p.phone   = 'all' or (p.phone   = 'cohort' and m.cohort = public.my_cohort()) then p.phone end as phone_scope
from public.members m
join public.member_privacy p on p.member_id = m.id
where m.status = 'approved' and public.is_approved();

revoke all on public.directory from anon;
grant select on public.directory to authenticated;
