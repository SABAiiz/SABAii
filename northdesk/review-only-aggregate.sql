-- Northdesk isolated aggregate endpoint; review before running in production.
begin;
create or replace function public.northdesk_overview(p_days integer default 30)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='admin') then
  raise exception 'access denied' using errcode='42501';
 end if;
 if p_days not in (7,30) then raise exception 'invalid period'; end if;
 select jsonb_build_object('reports',(select count(*) from public.content_reports),'points',jsonb_agg(jsonb_build_object('day',d.day::date,'opens',null,'created',(select count(*) from public.items i where i.kind='task' and (i.data->>'created_at') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' and left(i.data->>'created_at',10)=d.day::date::text),'completed',(select count(*) from public.items i where i.kind='task' and (i.data->>'completed_at') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' and left(i.data->>'completed_at',10)=d.day::date::text)) order by d.day)) into result
 from generate_series((now() at time zone 'Asia/Bangkok')::date-(p_days-1),(now() at time zone 'Asia/Bangkok')::date,interval '1 day') d(day);
 return result;
end $$;
revoke all on function public.northdesk_overview(integer) from public,anon,authenticated;
grant execute on function public.northdesk_overview(integer) to authenticated;
commit;
