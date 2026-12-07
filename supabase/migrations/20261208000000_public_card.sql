-- =====================================================================
-- 공개 명함 링크 (보안 규칙 예외: 내 명함 1장만 로그인 없이 볼 수 있음)
-- 새 표 1개 + 새 함수 1개 + 새 사진 보관함 1개를 "추가"만 한다.
-- 기존 표·데이터는 지우거나 바꾸지 않는다. 여러 번 실행해도 안전하다.
-- =====================================================================

-- 공개용 내 명함 "복사본" (사용자당 1줄). 원본(people)이 아니라 내가 고른 항목만 따로 담는다.
create table if not exists public.public_cards (
  user_id      uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  slug         text not null unique,              -- 링크 주소의 긴 무작위 문자열
  enabled      boolean not null default true,     -- 끄면 링크가 열리지 않음
  data         jsonb not null default '{}'::jsonb, -- 공개할 항목 (이름·회사·전화 등)
  front_image  text,                              -- 공개 보관함 안의 사진 경로
  back_image   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.public_cards enable row level security;
-- 표 자체는 본인만 읽고 쓸 수 있다 (로그인 안 한 사람은 표를 직접 못 읽음 → 링크 목록도 못 봄)
drop policy if exists "본인 데이터만" on public.public_cards;
create policy "본인 데이터만" on public.public_cards for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.public_cards to authenticated;

drop trigger if exists set_updated_at on public.public_cards;
create trigger set_updated_at before update on public.public_cards
  for each row execute function public.set_updated_at();

-- 로그인 안 한 사람은 "정확한 링크 문자열"을 알 때만, 켜져 있는 1장만 받을 수 있다
create or replace function public.get_public_card(p_slug text)
returns table (data jsonb, front_image text, back_image text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.data, c.front_image, c.back_image
  from public.public_cards c
  where c.slug = p_slug and c.enabled and length(p_slug) >= 20
  limit 1;
$$;
revoke all on function public.get_public_card(text) from public;
grant execute on function public.get_public_card(text) to anon, authenticated;

-- 공개 명함 사진 보관함: 주소(무작위 파일 이름)를 아는 사람만 사진을 볼 수 있다.
-- 목록 보기는 막혀 있고, 올리기·지우기는 본인 폴더만.
insert into storage.buckets (id, name, public)
values ('public-cards', 'public-cards', true)
on conflict (id) do nothing;

drop policy if exists "공개 명함 사진 보기(본인)" on storage.objects;
create policy "공개 명함 사진 보기(본인)" on storage.objects for select to authenticated
  using (bucket_id = 'public-cards' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "공개 명함 사진 올리기" on storage.objects;
create policy "공개 명함 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'public-cards' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "공개 명함 사진 지우기" on storage.objects;
create policy "공개 명함 사진 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'public-cards' and (storage.foldername(name))[1] = (select auth.uid())::text);
