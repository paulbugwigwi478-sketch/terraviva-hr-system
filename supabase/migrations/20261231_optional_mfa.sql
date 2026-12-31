-- Accounts with a verified authenticator need an aal2 session. Others are unaffected.
create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt()->>'aal','') = 'aal2'
    or not exists(select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified');
$$;
grant execute on function public.mfa_ok() to anon, authenticated, service_role;
-- Runs before every Data API request (tables and functions).
create or replace function public.check_mfa() returns void
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and not public.mfa_ok() then
    raise sqlstate 'PT403' using message = 'Authenticator code required';
  end if;
end $$;
grant execute on function public.check_mfa() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'public.check_mfa';
notify pgrst, 'reload config';
drop policy if exists require_mfa on storage.objects;
create policy require_mfa on storage.objects as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
