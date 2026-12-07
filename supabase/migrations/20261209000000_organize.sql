-- =====================================================================
-- 디자인 4단계: 즐겨찾기 · 그룹 · 연락 알림
-- people 에 칸 3개 + 새 표 2개를 "추가"만 한다. 기존 데이터는 지우거나 바꾸지 않는다.
-- 여러 번 실행해도 안전하다 (if not exists).
-- =====================================================================

-- 즐겨찾기, 다음 연락 날짜·메모
alter table public.people add column if not exists is_favorite    boolean not null default false;
alter table public.people add column if not exists follow_up_on   date;
alter table public.people add column if not exists follow_up_note text;
create index if not exists people_follow_up_idx on public.people (user_id, follow_up_on) where follow_up_on is not null;

-- 내가 이름 붙이는 그룹 (예: 2027 사업 파트너)
create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  color       text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

-- 누가 어느 그룹에 (한 사람이 여러 그룹 가능). 그룹이나 사람을 지우면 이 줄만 함께 지워진다.
create table if not exists public.person_groups (
  person_id   uuid not null references public.people(id) on delete cascade,
  group_id    uuid not null references public.groups(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (person_id, group_id)
);
create index if not exists person_groups_group_idx on public.person_groups (group_id);

-- 보안: 본인 데이터만
alter table public.groups enable row level security;
alter table public.person_groups enable row level security;
drop policy if exists "본인 데이터만" on public.groups;
create policy "본인 데이터만" on public.groups for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "본인 데이터만" on public.person_groups;
create policy "본인 데이터만" on public.person_groups for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.groups to authenticated;
grant select, insert, update, delete on public.person_groups to authenticated;

drop trigger if exists set_updated_at on public.groups;
create trigger set_updated_at before update on public.groups
  for each row execute function public.set_updated_at();
