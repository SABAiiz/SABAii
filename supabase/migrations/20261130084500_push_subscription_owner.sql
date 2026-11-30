-- Keep a browser push subscription attached to the account that registered it.
create or replace function public.push_subscribe(
  p_endpoint text, p_p256dh text, p_auth text,
  p_tz text default 'Asia/Bangkok', p_remind_at time default '19:00'
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  tz text := coalesce(p_tz, 'Asia/Bangkok');
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then tz := 'Asia/Bangkok'; end if;

  insert into public.push_subs (endpoint, user_id, p256dh, auth, tz, remind_at)
  values (p_endpoint, uid, p_p256dh, p_auth, tz, coalesce(p_remind_at, '19:00'))
  on conflict (endpoint) do update set
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    tz = excluded.tz,
    remind_at = excluded.remind_at,
    updated_at = now(),
    last_sent = case when public.push_subs.remind_at = excluded.remind_at then public.push_subs.last_sent end
  where public.push_subs.user_id = excluded.user_id;

  if not found then
    raise exception 'การแจ้งเตือนบนเครื่องนี้ผูกกับบัญชีอื่น กรุณาเปิดการแจ้งเตือนใหม่' using errcode = 'PT409';
  end if;
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke all on function public.push_subscribe(text, text, text, text, time), public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text, time), public.push_unsubscribe(text) to authenticated;
