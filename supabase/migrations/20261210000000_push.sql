-- =====================================================================
-- 휴대폰 알림 (Web Push)
-- 새 표 2개 + 함수 2개를 "추가"만 한다. 기존 데이터는 지우거나 바꾸지 않는다. 여러 번 실행해도 안전하다.
-- =====================================================================

-- 알림을 받을 휴대폰(브라우저) 주소. 휴대폰마다 1줄.
create table if not exists public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint      text not null unique,   -- 푸시 서비스 주소
  p256dh        text not null,          -- 알림 내용 암호화용 공개키
  auth          text not null,
  created_at    timestamptz not null default now(),
  last_sent_at  timestamptz
);

-- 매일 아침 예약 작업 확인값 (CRON_SECRET 의 sha256 값만 저장, 원래 값은 Vercel에만 있음)
create table if not exists public.push_settings (
  user_id          uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  cron_token_hash  text not null,
  updated_at       timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.push_settings enable row level security;
drop policy if exists "본인 데이터만" on public.push_subscriptions;
create policy "본인 데이터만" on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "본인 데이터만" on public.push_settings;
create policy "본인 데이터만" on public.push_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_settings to authenticated;

-- 매일 아침 예약 작업용: 비밀값이 맞을 때만, 오늘(한국 시간) 연락할 사람 수·이름(최대 3명)과 알림 주소를 돌려준다
create or replace function public.get_due_push(p_secret text)
returns table (endpoint text, p256dh text, auth text, due_count int, names text[])
language sql
stable
security definer
set search_path = ''
as $$
  with owners as (
    select s.user_id from public.push_settings s
    where length(p_secret) >= 32
      and s.cron_token_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')
  ),
  due as (
    select p.user_id, count(*)::int as due_count,
           (array_agg(p.name order by p.follow_up_on, p.name))[1:3] as names
    from public.people p
    join owners o on o.user_id = p.user_id
    where not p.is_me and p.follow_up_on <= (now() at time zone 'Asia/Seoul')::date
    group by p.user_id
  )
  select ps.endpoint, ps.p256dh, ps.auth, d.due_count, d.names
  from due d join public.push_subscriptions ps on ps.user_id = d.user_id;
$$;
revoke all on function public.get_due_push(text) from public;
grant execute on function public.get_due_push(text) to anon, authenticated;

-- 예약 작업용: 더 이상 쓰지 않는 휴대폰 주소(앱 삭제 등) 지우기 / 보낸 시각 기록
create or replace function public.mark_push_result(p_secret text, p_endpoint text, p_gone boolean)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  with owners as (
    select s.user_id from public.push_settings s
    where length(p_secret) >= 32
      and s.cron_token_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')
  ),
  removed as (
    delete from public.push_subscriptions ps
    using owners o
    where p_gone and ps.user_id = o.user_id and ps.endpoint = p_endpoint
    returning 1
  )
  update public.push_subscriptions ps set last_sent_at = now()
  from owners o
  where not p_gone and ps.user_id = o.user_id and ps.endpoint = p_endpoint;
$$;
revoke all on function public.mark_push_result(text, text, boolean) from public;
grant execute on function public.mark_push_result(text, text, boolean) to anon, authenticated;
