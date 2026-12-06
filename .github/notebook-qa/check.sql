set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$
declare
  first_op uuid := '00000000-0000-0000-0000-000000000011';
  second_op uuid := '00000000-0000-0000-0000-000000000012';
  delete_op uuid := '00000000-0000-0000-0000-000000000013';
  header jsonb := '{"id":"p","has_body":true}';
  body_a jsonb := '{"strokes":[{"id":"A"}],"texts":[],"imgs":[],"shapes":[],"lines":[]}';
  body_ab jsonb := '{"strokes":[{"id":"A"},{"id":"B"}],"texts":[],"imgs":[],"shapes":[],"lines":[]}';
  revision bigint;
begin
  if public.sync_page_read('p', null) #>> '{seq}' is distinct from '1' then raise exception 'legacy snapshot missing'; end if;
  revision := public.sync_page_write('p', 1, first_op, header, body_a, body_a)::bigint;
  if revision is distinct from 2 then raise exception 'first write failed'; end if;
  if exists (select 1 from public.items where id = 'p' and kind = 'page') then raise exception 'legacy pull saw a converted page'; end if;
  perform set_config('request.headers', '{"x-client-info":"sabaii-notebook-v2"}', false);
  if not exists (select 1 from public.items where id = 'p' and kind = 'page') then raise exception 'new client could not pull revision'; end if;
  perform set_config('request.headers', '{}', false);
  if public.sync_page_write('p', 1, second_op, header, body_ab) is not null then raise exception 'stale write succeeded'; end if;
  if public.sync_page_read('p', null) -> 'body' is distinct from body_a then raise exception 'stale write modified body'; end if;
  revision := public.sync_page_write('p', revision, second_op, header, body_ab)::bigint;
  if revision is distinct from 3 then raise exception 'retry failed'; end if;
  if public.sync_page_write('p', revision, first_op, header, body_a) is distinct from '2' then raise exception 'receipt missing'; end if;
  if public.sync_page_read('p', first_op) ->> 'acknowledged' is distinct from 'true' then raise exception 'receipt not visible'; end if;
  if public.sync_page_read('p', null, true) -> 'legacy_body' is distinct from body_a then raise exception 'legacy snapshot was not retained'; end if;
  if public.sync_page_read('p', null) -> 'body' is distinct from body_ab then raise exception 'retry did not preserve current body'; end if;
  begin
    perform public.sync_push('[{"kind":"page","id":"p","data":{"id":"p"},"updated_at":"2026-01-01T00:00:00Z"}]');
    raise exception 'legacy writer succeeded';
  exception when sqlstate '55000' then null;
  end;
  if public.sync_push('[{"kind":"task","id":"t","data":{"id":"t"},"updated_at":"2026-01-01T00:00:00Z"}]') is distinct from 1 then raise exception 'ordinary task write failed'; end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
  if public.sync_page_read('p', first_op) is not null then raise exception 'cross-account page read'; end if;
  if public.sync_page_write('p', revision, second_op, header, body_a) is not null then raise exception 'cross-account revision accepted'; end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
  if public.sync_page_write('p', revision, delete_op, null, null) is null then raise exception 'delete not committed'; end if;
  if public.sync_page_read('p', delete_op) ->> 'deleted' is distinct from 'true' then raise exception 'tombstone missing'; end if;
  if public.sync_page_read('p', delete_op) -> 'body' is distinct from 'null'::jsonb then raise exception 'deleted body remains'; end if;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('anon','public.sync_page_write(text,bigint,uuid,jsonb,jsonb,jsonb)','EXECUTE') then raise exception 'anon write grant'; end if;
  if has_function_privilege('anon','public.sync_page_read(text,uuid,boolean)','EXECUTE') then raise exception 'anon read grant'; end if;
end;
$$;
select 'Notebook migration checks passed' as result;
