-- 29.11.2026, security audit. Two SECURITY DEFINER trigger functions were callable through /rest/v1/rpc by anyone.
-- Triggers keep working without EXECUTE for these roles (Postgres checks it when the trigger is created, not when it fires).
-- is_admin() stays callable: the RLS policies and the Desk depend on it.
revoke execute on function public.virtual_shows_guard() from anon, authenticated, public;
revoke execute on function public.works_keep_review() from anon, authenticated, public;
