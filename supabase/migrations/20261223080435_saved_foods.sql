-- Foods a person uses often, with the numbers from the label, per serving.

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  serving_name text not null check (char_length(serving_name) between 1 and 40),
  serving_grams numeric not null check (serving_grams > 0),
  calories numeric not null check (calories >= 0),
  protein_g numeric not null check (protein_g >= 0),
  carbs_g numeric not null check (carbs_g >= 0),
  fat_g numeric not null check (fat_g >= 0),
  -- Null when the label doesn't say.
  fiber_g numeric check (fiber_g >= 0),
  sugar_g numeric check (sugar_g >= 0),
  saturated_fat_g numeric check (saturated_fat_g >= 0),
  sodium_mg numeric check (sodium_mg >= 0),
  created_at timestamptz not null default now()
);

create unique index foods_user_id_name_idx on public.foods (user_id, lower(name));

-- New tables are not reachable through the Supabase API without explicit grants.
revoke all on public.foods from anon;
grant select, insert, update, delete on public.foods to authenticated;

alter table public.foods enable row level security;

create policy "foods_select_own" on public.foods
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "foods_insert_own" on public.foods
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "foods_update_own" on public.foods
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "foods_delete_own" on public.foods
  for delete to authenticated
  using (user_id = (select auth.uid()));
