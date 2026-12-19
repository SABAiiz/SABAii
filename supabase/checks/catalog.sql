-- READ-ONLY. Exports the security-relevant shape of the live database as ONE JSON value, so it can be compared with
-- supabase/migrations (lost/unapplied migrations, functions edited by hand, missing permission changes).
-- Changes nothing: only reads system catalogs.
--
-- 1. Supabase dashboard → SQL editor → paste this file → Run
-- 2. Copy the single result cell → save it as prod-catalog.json (anywhere outside the repo — do not commit it)
-- 3. node scripts/db-drift.mjs path/to/prod-catalog.json
select jsonb_build_object(
  'taken_at', now(),
  'functions', (
    select jsonb_agg(jsonb_build_object(
             'schema', n.nspname,
             'name', p.proname,
             'args', pg_get_function_identity_arguments(p.oid),
             'definer', p.prosecdef,
             'config', p.proconfig,
             'acl', p.proacl::text[],
             'md5', md5(p.prosrc))
           order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')),   -- skip extension functions
  'tables', (
    select jsonb_agg(jsonb_build_object(
             'schema', n.nspname, 'name', c.relname, 'kind', c.relkind,
             'rls', c.relrowsecurity, 'acl', c.relacl::text[])
           order by n.nspname, c.relname)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind in ('r', 'p', 'v', 'm')),
  'policies', (
    select jsonb_agg(jsonb_build_object(
             'table', schemaname || '.' || tablename, 'name', policyname, 'cmd', cmd, 'roles', roles)
           order by schemaname, tablename, policyname)
    from pg_policies where schemaname in ('public', 'private', 'storage', 'realtime')),
  'buckets', (
    select jsonb_agg(jsonb_build_object('id', id, 'public', public, 'size', file_size_limit, 'types', allowed_mime_types) order by id)
    from storage.buckets),
  'cron', (
    select jsonb_agg(jsonb_build_object('name', jobname, 'schedule', schedule, 'active', active) order by jobname)
    from cron.job)
) as catalog;
