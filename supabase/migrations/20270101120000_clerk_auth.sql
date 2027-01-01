-- Sign-in moves from Supabase Auth to Clerk, whose user IDs are text like 'user_2abc' and not UUIDs.
-- Rows keep the owner they have. Each policy now reads the ID straight from the token, so Supabase Auth
-- sessions keep working until the rows are moved to a Clerk user.

begin;

-- Policies hold on to the column's type, so they come off first and go back on below.
do $$
declare
  t text;
begin
  foreach t in array array['meals', 'profile', 'weigh_ins', 'foods'] loop
    execute format('drop policy %I on public.%I', t || '_select_own', t);
    execute format('drop policy %I on public.%I', t || '_insert_own', t);
    execute format('drop policy %I on public.%I', t || '_update_own', t);
    execute format('drop policy %I on public.%I', t || '_delete_own', t);

    -- Clerk's users aren't in auth.users. Deleting a user no longer deletes their rows.
    execute format('alter table public.%I drop constraint %I', t, t || '_user_id_fkey');
    execute format('alter table public.%I alter column user_id drop default', t);
    execute format('alter table public.%I alter column user_id type text using user_id::text', t);
    execute format('alter table public.%I alter column user_id set default (auth.jwt() ->> ''sub'')', t);

    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.jwt() ->> ''sub''))',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.jwt() ->> ''sub''))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.jwt() ->> ''sub'')) '
      'with check (user_id = (select auth.jwt() ->> ''sub''))',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.jwt() ->> ''sub''))',
      t || '_delete_own', t);
  end loop;
end
$$;

commit;
