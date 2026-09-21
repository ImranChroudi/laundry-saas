-- ============================================================================
-- 0002_fix_pgcrypto_digest.sql
-- verify_login_code() failed at runtime with:
--   "42883 function digest(text, unknown) does not exist"
--
-- Why: on Supabase, pgcrypto is installed in the `extensions` schema, but the
-- SECURITY DEFINER function pinned search_path to `public` only, so the
-- pgcrypto digest() helper was not resolvable inside the function body.
--
-- Fix: include the extensions schema in search_path and call
-- extensions.digest() explicitly. Only this function needed changing.
--
-- Run this in the Supabase Dashboard → SQL Editor. No other actions needed.
-- ============================================================================

create or replace function public.verify_login_code(p_user_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v          jsonb;
  v_attempts int;
begin
  if p_user_id is distinct from (select auth.uid())::uuid then
    raise exception 'forbidden';
  end if;

  -- sweep expired rows for this user
  delete from public.login_codes
   where user_id = p_user_id
     and verified_at is null
     and expires_at <= now();

  select case
    when c.id is null
      then jsonb_build_object('ok', false, 'reason', 'not_found')
    when c.attempts >= 5
      then jsonb_build_object('ok', false, 'reason', 'locked')
    when now() > c.expires_at
      then jsonb_build_object('ok', false, 'reason', 'expired')
    when encode(extensions.digest(c.code_salt || p_code, 'sha256'), 'hex') <> c.code_hash
      then jsonb_build_object('ok', false, 'reason', 'invalid')
    else jsonb_build_object('ok', true)
  end into v
  from (
    select *
    from public.login_codes
    where user_id = p_user_id
      and verified_at is null
    order by created_at desc
    limit 1
  ) c;

  if (v ->> 'ok') = 'false' and (v ->> 'reason') = 'invalid' then
    update public.login_codes
       set attempts = attempts + 1
     where user_id = p_user_id
       and verified_at is null
     returning attempts into v_attempts;

    v := v || jsonb_build_object('attempts_left', greatest(0, 5 - v_attempts));

    if v_attempts >= 5 then
      delete from public.login_codes
       where user_id = p_user_id
         and verified_at is null;
    end if;
  elsif (v ->> 'ok') = 'true' then
    -- single-use: invalidate this and any sibling rows at once
    delete from public.login_codes where user_id = p_user_id;
  end if;

  return v;
end;
$$;

grant execute on function public.verify_login_code(uuid, text) to authenticated;