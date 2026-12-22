-- Macro tracker: meals, profile and weigh-ins for one signed-in user.

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  raw_text text not null,
  title text not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  eaten_on date not null,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  calories numeric not null check (calories >= 0),
  protein_g numeric not null check (protein_g >= 0),
  carbs_g numeric not null check (carbs_g >= 0),
  fat_g numeric not null check (fat_g >= 0),
  fiber_g numeric not null check (fiber_g >= 0),
  sugar_g numeric not null check (sugar_g >= 0),
  saturated_fat_g numeric not null check (saturated_fat_g >= 0),
  sodium_mg numeric not null check (sodium_mg >= 0),
  created_at timestamptz not null default now()
);

create index meals_user_id_eaten_on_idx on public.meals (user_id, eaten_on desc);

create table public.profile (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  sex text not null check (sex in ('male', 'female')),
  birth_date date not null,
  height_cm numeric not null check (height_cm > 0),
  activity_level text not null
    check (activity_level in ('sedentary', 'light', 'moderate', 'very_active', 'extra_active')),
  start_weight_kg numeric not null check (start_weight_kg > 0),
  start_date date not null,
  goal_weight_kg numeric not null check (goal_weight_kg > 0),
  maintenance_calories integer not null check (maintenance_calories > 0),
  deficit_calories integer not null check (deficit_calories >= 0),
  protein_g numeric not null check (protein_g >= 0),
  carbs_g numeric not null check (carbs_g >= 0),
  fat_g numeric not null check (fat_g >= 0),
  fiber_g numeric not null check (fiber_g >= 0),
  constraint goal_below_start check (goal_weight_kg < start_weight_kg)
);

create table public.weigh_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weighed_on date not null,
  weight_kg numeric not null check (weight_kg > 0),
  unique (user_id, weighed_on)
);

-- New tables are not reachable through the Supabase API without explicit grants.
revoke all on public.meals, public.profile, public.weigh_ins from anon;
grant select, insert, update, delete
  on public.meals, public.profile, public.weigh_ins
  to authenticated;

alter table public.meals enable row level security;
alter table public.profile enable row level security;
alter table public.weigh_ins enable row level security;

create policy "meals_select_own" on public.meals
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "meals_insert_own" on public.meals
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "meals_update_own" on public.meals
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "meals_delete_own" on public.meals
  for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "profile_select_own" on public.profile
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "profile_insert_own" on public.profile
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "profile_update_own" on public.profile
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "profile_delete_own" on public.profile
  for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "weigh_ins_select_own" on public.weigh_ins
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "weigh_ins_insert_own" on public.weigh_ins
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "weigh_ins_update_own" on public.weigh_ins
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "weigh_ins_delete_own" on public.weigh_ins
  for delete to authenticated
  using (user_id = (select auth.uid()));
