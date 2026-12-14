-- Read the client capability once per statement, keeping the same ownership and
-- notebook compatibility rules as 20261206_0024_notebook_page_revisions.sql.
alter policy "items: read own" on public.items
using (
  user_id = (select auth.uid())
  and (
    kind <> 'page'
    or not (coalesce(data, '{}'::jsonb) ? 'body_revision')
    or (select nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info')
      = 'sabaii-notebook-v2'
  )
);
