-- =====================================================================
-- 로그인한 사용자(authenticated)에게 표 읽기·쓰기 권한 부여
-- 로그인 안 한 사용자(anon)에게는 권한을 주지 않는다.
-- 어떤 행을 볼 수 있는지는 RLS("본인 데이터만")가 다시 한 번 제한한다.
-- 데이터를 지우거나 바꾸지 않으며, 여러 번 실행해도 안전하다.
-- =====================================================================
grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.org_types,
  public.expertise_fields,
  public.roles,
  public.relationship_types,
  public.people,
  public.business_cards,
  public.person_expertise,
  public.events,
  public.meetings,
  public.relationships,
  public.ai_queries
to authenticated;
