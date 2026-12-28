-- ==========================================
-- portfoaad TKD - Supabase Database Schema
-- ==========================================

create extension if not exists "pgcrypto";

-- 1. جدول الحسابات والأدوار (مرتبط بـ auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'player' check (role in ('coach', 'player')),
  created_at timestamptz not null default now()
);

-- 2. جدول اللاعبين
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  age int check (age is null or (age >= 5 and age <= 90)),
  weight_kg numeric(5,2) not null check (weight_kg > 0 and weight_kg <= 250),
  belt text not null default 'أبيض',
  phone text,
  status text not null default 'نشط' check (status in ('نشط', 'غير نشط')),
  created_at timestamptz not null default now()
);

-- 3. جدول الحصص التدريبية
create table if not exists public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  session_date date not null,
  session_time time not null default '18:00',
  focus text,
  coach_name text not null default 'كابتن معاذ',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 4. جدول الحضور والغياب
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('حاضر', 'غائب', 'متأخر')),
  marked_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (player_id, attendance_date)
);

-- 5. جدول البطولات والفعاليات
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  event_date date not null,
  location text not null default 'يُحدد لاحقاً',
  event_type text not null default 'بطولة' check (event_type in ('بطولة', 'تدريب', 'معسكر', 'أخرى')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 6. جدول النتائج والإنجازات
create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  event_name text not null,
  achievement text not null check (achievement in ('ذهب', 'فضة', 'برونز', 'مشاركة')),
  result_date date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 7. جدول ترقيات الأحزمة (متوافق مع records.js)
create table if not exists public.belt_promotions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  old_belt text not null,
  new_belt text not null,
  promoted_at date not null,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 8. جدول سجل البطولات التفصيلي (متوافق مع records.js)
create table if not exists public.championships (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  tournament_name text not null,
  level text,
  medal text,
  event_date date not null,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- إنشاء بروفايل تلقائي عند تسجيل مستخدم جديد من Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case
      when new.raw_user_meta_data->>'role' in ('coach', 'player') then new.raw_user_meta_data->>'role'
      else 'player'
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- دالة مساعدة للتحقق هل المستخدم مدرب
create or replace function public.is_coach()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'coach'
  );
$$;

-- ==========================================
-- Row Level Security (RLS)
-- ==========================================
alter table public.profiles enable row level security;
alter table public.players enable row level security;
alter table public.training_sessions enable row level security;
alter table public.attendance enable row level security;
alter table public.events enable row level security;
alter table public.results enable row level security;
alter table public.belt_promotions enable row level security;
alter table public.championships enable row level security;

-- profiles: كل مستخدم يقرأ بروفايله، والمدرب يقرأ الكل
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_coach());

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));

-- players: اللاعب يرى ملفه فقط، والمدرب يتحكم في الكل
create policy "players_select" on public.players
  for select to authenticated
  using (user_id = auth.uid() or public.is_coach());

create policy "players_insert_coach" on public.players
  for insert to authenticated
  with check (public.is_coach());

create policy "players_update_coach" on public.players
  for update to authenticated
  using (public.is_coach())
  with check (public.is_coach());

create policy "players_delete_coach" on public.players
  for delete to authenticated
  using (public.is_coach());

-- training_sessions: قراءة للجميع، تعديل للمدرب
create policy "sessions_select" on public.training_sessions
  for select to authenticated using (true);

create policy "sessions_write_coach" on public.training_sessions
  for all to authenticated
  using (public.is_coach())
  with check (public.is_coach());

-- events: قراءة للجميع، تعديل للمدرب
create policy "events_select" on public.events
  for select to authenticated using (true);

create policy "events_write_coach" on public.events
  for all to authenticated
  using (public.is_coach())
  with check (public.is_coach());

-- attendance: اللاعب يرى حضوره فقط، المدرب يتحكم
create policy "attendance_select" on public.attendance
  for select to authenticated
  using (
    public.is_coach()
    or exists (select 1 from public.players p where p.id = player_id and p.user_id = auth.uid())
  );

create policy "attendance_write_coach" on public.attendance
  for all to authenticated
  using (public.is_coach())
  with check (public.is_coach());

-- results: اللاعب يرى نتائجه، المدرب يتحكم
create policy "results_select" on public.results
  for select to authenticated
  using (
    public.is_coach()
    or exists (select 1 from public.players p where p.id = player_id and p.user_id = auth.uid())
  );

create policy "results_write_coach" on public.results
  for all to authenticated
  using (public.is_coach())
  with check (public.is_coach());

-- belt_promotions: اللاعب يرى ترقياته، المدرب يتحكم
create policy "belts_select" on public.belt_promotions
  for select to authenticated
  using (
    public.is_coach()
    or exists (select 1 from public.players p where p.id = player_id and p.user_id = auth.uid())
  );

create policy "belts_write_coach" on public.belt_promotions
  for all to authenticated
  using (public.is_coach())
  with check (public.is_coach());

-- championships: اللاعب يرى بطولاته، المدرب يتحكم
create policy "champs_select" on public.championships
  for select to authenticated
  using (
    public.is_coach()
    or exists (select 1 from public.players p where p.id = player_id and p.user_id = auth.uid())
  );

create policy "champs_write_coach" on public.championships
  for all to authenticated
  using (public.is_coach())
  with check (public.is_coach());