-- =====================================================================
-- 구글 주소록 동기화 (앱 → 구글, 한 방향)
-- 새 표 1개 + people 에 칸 3개를 "추가"만 한다. 기존 데이터는 지우거나 바꾸지 않는다.
-- 여러 번 실행해도 안전하다 (if not exists).
-- =====================================================================

-- 구글 연결 정보 (사용자당 1줄). 토큰은 서버에서 암호화해서 넣는다.
create table if not exists public.google_connections (
  user_id            uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  google_email       text,
  refresh_token_enc  text not null,          -- 암호화된 구글 갱신 토큰
  contact_group      text,                   -- "명함 네트워크" 라벨 (contactGroups/...)
  last_synced_at     timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

alter table public.google_connections enable row level security;
drop policy if exists "본인 데이터만" on public.google_connections;
create policy "본인 데이터만" on public.google_connections for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.google_connections to authenticated;

drop trigger if exists set_updated_at on public.google_connections;
create trigger set_updated_at before update on public.google_connections
  for each row execute function public.set_updated_at();

-- 사람 ↔ 구글 연락처 짝
alter table public.people add column if not exists google_resource_name text; -- people/c123...
alter table public.people add column if not exists google_etag text;          -- 구글 쪽 버전
alter table public.people add column if not exists google_synced_at timestamptz;
