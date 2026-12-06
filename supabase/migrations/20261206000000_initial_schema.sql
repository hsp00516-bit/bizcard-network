-- =====================================================================
-- bizcard-network 초기 DB 설계 (0단계)
-- 1~5단계에 필요한 표를 모두 만들고, 분류 기본값과 "나"를 넣는다.
-- Supabase SQL Editor에 통째로 붙여넣고 한 번만 Run 한다.
-- (전체가 한 번에 실행되므로, 중간에 오류가 나면 아무것도 만들어지지 않는다)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 공통: 수정 시각 자동 기록
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- A. 분류표 (화면에서 추가·수정 가능)
-- ---------------------------------------------------------------------

-- 조직 유형: parent_id 가 비어 있으면 대분류, 있으면 세부 분류
create table public.org_types (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id   uuid references public.org_types(id) on delete restrict,
  name        text not null,
  color       text,                        -- 대분류만 사용 (네트워크 지도 색깔)
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique nulls not distinct (user_id, parent_id, name)
);

-- 전문 분야 (사람당 여러 개)
create table public.expertise_fields (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

-- 역할 (사람당 1개)
create table public.roles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

-- 관계 유형 (사람 간 연결)
create table public.relationship_types (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  is_directed boolean not null default false, -- 방향이 있는 관계인지 (예: 소개해 준 사람)
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

-- ---------------------------------------------------------------------
-- B. 핵심 표
-- ---------------------------------------------------------------------

-- 사람: 현재 정보(최신 명함 기준) + 분류
create table public.people (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  is_me         boolean not null default false,   -- 네트워크 지도의 중심 "나"
  name          text not null,
  company       text,
  department    text,
  title         text,
  mobile        text,                             -- 010-1234-5678 형식
  phone         text,
  fax           text,
  email         text,
  address       text,
  website       text,
  memo          text,
  org_type_id   uuid references public.org_types(id) on delete set null,
  role_id       uuid references public.roles(id) on delete set null,
  ai_suggestion jsonb,                            -- 확정 전 AI 분류 제안 임시 보관
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index people_one_me_per_user on public.people (user_id) where is_me;
create index people_mobile_idx on public.people (user_id, mobile);
create index people_email_idx  on public.people (user_id, lower(email));

-- 명함: 한 장당 한 줄, 한 사람에 여러 장(이직 이력)
create table public.business_cards (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  person_id        uuid not null references public.people(id) on delete cascade,
  front_image_path text,                          -- 저장소 card-images 안의 경로
  back_image_path  text,
  ocr_raw          jsonb,                         -- Gemini OCR 원본 결과
  name             text,
  company          text,
  department       text,
  title            text,
  mobile           text,
  phone            text,
  fax              text,
  email            text,
  address          text,
  website          text,
  received_on      date not null default current_date,
  is_current       boolean not null default true, -- 현재 명함 여부
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index cards_one_current_per_person on public.business_cards (person_id) where is_current;
create index cards_person_idx on public.business_cards (person_id);

-- 사람 ↔ 전문 분야 (확정된 것만 저장, 출처 표시)
create table public.person_expertise (
  person_id     uuid not null references public.people(id) on delete cascade,
  expertise_id  uuid not null references public.expertise_fields(id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source        text not null default 'manual' check (source in ('manual', 'ai')),
  created_at    timestamptz not null default now(),
  primary key (person_id, expertise_id)
);

-- 행사
create table public.events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  held_on     date,
  location    text,
  memo        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 만남 기록 (한 사람에 여러 번)
create table public.meetings (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  person_id   uuid not null references public.people(id) on delete cascade,
  event_id    uuid references public.events(id) on delete set null,
  met_on      date not null default current_date,
  location    text,
  notes       text,                               -- 대화 메모
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index meetings_person_idx on public.meetings (person_id);
create index meetings_event_idx  on public.meetings (event_id);

-- 사람 간 관계 (확정 = 실선, AI 추천 = 점선)
create table public.relationships (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users(id) on delete cascade,
  person_a_id           uuid not null references public.people(id) on delete cascade,
  person_b_id           uuid not null references public.people(id) on delete cascade,
  relationship_type_id  uuid references public.relationship_types(id) on delete set null,
  notes                 text,
  source                text not null default 'manual' check (source in ('manual', 'same_event', 'ai')),
  status                text not null default 'confirmed' check (status in ('suggested', 'confirmed', 'dismissed')),
  ai_reason             text,                     -- AI가 추천한 이유
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (person_a_id <> person_b_id),
  unique nulls not distinct (person_a_id, person_b_id, relationship_type_id)
);
create index relationships_a_idx on public.relationships (person_a_id);
create index relationships_b_idx on public.relationships (person_b_id);

-- AI 질문 기록 (5단계)
create table public.ai_queries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null default 'question' check (kind in ('question', 'connect', 'path')),
  question    text,
  answer      jsonb,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 수정 시각 자동 기록 연결
-- ---------------------------------------------------------------------
create trigger set_updated_at before update on public.org_types          for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.expertise_fields   for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.roles              for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.relationship_types for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.people             for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.business_cards     for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.events             for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.meetings           for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.relationships      for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- C. 보안 (RLS): 로그인한 본인 데이터만 보고 쓸 수 있다
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'org_types', 'expertise_fields', 'roles', 'relationship_types',
    'people', 'business_cards', 'person_expertise', 'events',
    'meetings', 'relationships', 'ai_queries'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "본인 데이터만" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- 명함 이미지 저장소(card-images, 비공개): 내 폴더(사용자ID/...)만 접근
create policy "명함 이미지 보기" on storage.objects for select to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "명함 이미지 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "명함 이미지 수정" on storage.objects for update to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "명함 이미지 삭제" on storage.objects for delete to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- D. 기본값 넣기: 분류 목록 + "나"
-- (Authentication에 만들어 둔 내 계정 앞으로 넣는다)
-- ---------------------------------------------------------------------
do $$
declare
  uid uuid;
  pid uuid;
  r   record;
begin
  select id into uid from auth.users order by created_at limit 1;
  if uid is null then
    raise exception '먼저 Supabase Authentication에서 내 계정을 만들어 주세요.';
  end if;

  -- 조직 유형 (대분류 + 세부 분류 + 지도 색깔)
  for r in
    select * from (values
      (1,  '정부·공공',          '#2563EB', array['정부부처', '공공기관', '지자체']),
      (2,  '대학·연구',          '#7C3AED', array['대학', '국책·민간 연구기관', '기업 연구소']),
      (3,  '약국·약사',          '#16A34A', array['개국약사', '근무약사', '체인·프랜차이즈 약국']),
      (4,  '의약품 유통',        '#EA580C', array['인체약 도매', '동물약 도매·도도매', '온라인 B2B몰']),
      (5,  '제조사',             '#DC2626', array['제약사', '동물약 제조사', '동물영양제·펫푸드 제조사', '건기식 제조사']),
      (6,  '디지털헬스케어·IT',  '#0891B2', array['약국 PMS·청구 SW', '헬스케어 플랫폼', 'AI·데이터', '비대면 진료·조제']),
      (7,  '약국 관련 기업',     '#CA8A04', array['프랜차이즈 본부', '컨설팅', '인테리어', '마케팅', '교육']),
      (8,  '언론·미디어',        '#DB2777', array['약업 전문지', '헬스케어·IT 전문 매체', '일반 언론']),
      (9,  '협회·단체',          '#92400E', array['약사회', '제약·유통 관련 협회', '동물약품 관련 단체', '학회']),
      (10, '기타',               '#6B7280', array['투자', '세무', '법무'])
    ) as t(ord, name, color, subs)
  loop
    insert into public.org_types (user_id, name, color, sort_order)
    values (uid, r.name, r.color, r.ord)
    returning id into pid;

    insert into public.org_types (user_id, parent_id, name, sort_order)
    select uid, pid, s, o
    from unnest(r.subs) with ordinality as u(s, o);
  end loop;

  -- 전문 분야
  insert into public.expertise_fields (user_id, name, sort_order)
  select uid, s, o from unnest(array[
    '인체약', '동물약', '동물영양제·펫푸드', '건강기능식품', '디지털헬스케어',
    'AI·데이터', '약국 경영·프랜차이즈', '유통·물류', '정책·규제·인허가',
    'R&D·임상', '마케팅·홍보', '교육·인력', '투자·사업개발'
  ]) with ordinality as u(s, o);

  -- 역할
  insert into public.roles (user_id, name, sort_order)
  select uid, s, o from unnest(array[
    '의사결정자', '실무 책임자', '연구자·교수', '정책 담당', '기자·편집자', '개인 사업자'
  ]) with ordinality as u(s, o);

  -- 관계 유형 (소개해 준 사람만 방향 있음)
  insert into public.relationship_types (user_id, name, is_directed, sort_order)
  select uid, s, s = '소개해 준 사람', o from unnest(array[
    '거래처', '공급사', '협력 파트너', '공동연구', '정책 자문', '언론 홍보',
    '투자', '소개해 준 사람', '같은 조직 출신', '함께 만남'
  ]) with ordinality as u(s, o);

  -- 네트워크 지도의 중심 "나"
  insert into public.people (user_id, is_me, name)
  values (uid, true, '나');
end;
$$;
