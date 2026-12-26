-- ข้อมูลสมมติของหน้าผู้ใช้ · การใช้งาน · ระบบ (รันต่อจาก seed-hub.sql · ห้ามรันบนฐานข้อมูลจริง)
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.d0() returns date language sql stable as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
-- 240 คนสมัครกระจาย 70 วัน
insert into auth.users (id, email, raw_user_meta_data) select pg_temp.u(1000 + g), 'kid' || g || '@school.test', jsonb_build_object('full_name', (array['ปาล์ม','น้ำฝน','ภูผา','ใบเฟิร์น','ต้นกล้า','มะปราง'])[1 + g % 6] || ' ' || g) from generate_series(1, 240) g;
update public.profiles set created_at = now() - make_interval(hours => (right(id::text, 4)::int - 1000) * 7) where right(id::text, 4)::int between 1001 and 1240;
update public.profiles set providers = case right(id::text, 4)::int % 10 when 0 then array['email'] when 1 then array['email'] when 2 then array['facebook'] when 3 then array['email','google'] else array['google'] end, sign_in_count = 3;
insert into private.daily_activity (day, user_id, first_at, version)
select d::date, p.id, least(now(), private.day0(d::date) + interval '7 hours' + make_interval(mins => right(p.id::text, 3)::int % 60)), '0.99.44'
from generate_series(pg_temp.d0() - 70, pg_temp.d0(), interval '1 day') d join public.profiles p on private.day0(d::date) + interval '1 day' > p.created_at
where (right(p.id::text, 4)::int * 31 + (d::date - date '2026-01-01') * 17) % 100 < case when right(p.id::text, 4)::int % 5 = 0 then 3 else 30 end on conflict do nothing;
update public.profiles p set last_seen_at = (select max(first_at) from private.daily_activity a where a.user_id = p.id);
update public.profiles set created_at = now() - make_interval(days => 71 + right(id::text, 4)::int) where right(id::text, 4)::int <= 160;
-- งาน 60 วัน · บางคนมีแต่งานตัวอย่าง
insert into public.items (user_id, kind, id, data, updated_at)
select p.id, 'task', 'n' || k, jsonb_build_object('created_at', to_char((p.created_at + make_interval(hours => k * 9)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'source', case when right(p.id::text, 4)::int % 4 = 1 then 'sample' else 'type' end, 'status', case when k % 2 = 0 then 'done' else 'todo' end), least(now(), p.created_at + make_interval(hours => k * 9))
from public.profiles p, generate_series(1, 12) k where right(p.id::text, 4)::int between 1001 and 1240 and p.created_at + make_interval(hours => k * 9) < now();
insert into public.items (user_id, kind, id, data, updated_at)
select pg_temp.u(1 + n % 160), 'task', 'o' || d || '-' || n, jsonb_build_object('created_at', to_char((now() - make_interval(days => d, mins => n % 160)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), now() - make_interval(days => d) from generate_series(15, 30) d, generate_series(1, 260) n where n < 150 + (d * 37) % 60;
insert into private.deleted_accounts (deleted_at, account_age_days, providers, items_count, reason) select now() - make_interval(hours => g * 70), g * 5 % 23, array['google'], g * 3 % 17, case when g = 2 then 'ไม่ได้ใช้แล้ว ติดต่อ kid@school.test 0812345678' end from generate_series(1, 14) g;
-- ห้อง
insert into public.rooms (id, name, code, created_by, created_at) select pg_temp.u(9100 + g), 'ห้อง ' || g, 'RMM' || translate(lpad(g::text, 3, 'A'), '0123456789', 'ABCDEFGHJK'), pg_temp.u(1000 + g), now() - make_interval(days => g * 3) from generate_series(1, 18) g;
insert into public.room_channels (id, room_id, name) select pg_temp.u(9200 + g), pg_temp.u(9100 + g), 'คุยเล่น2' from generate_series(1, 18) g;
insert into public.room_messages (room_id, channel_id, user_id, body, created_at) select pg_temp.u(9101 + n % 11), pg_temp.u(9201 + n % 11), pg_temp.u(1001 + n % 60), 'ข้อความลับของเด็ก', now() - make_interval(hours => n) from generate_series(1, 400) n;
-- AI: คนที่ 1050 ใช้เกิน 40 วันนี้
insert into private.ai_usage (user_id, day, n) select pg_temp.u(1000 + g), pg_temp.d0() - d, 1 + (g * d) % 9 from generate_series(1, 30) g, generate_series(0, 13) d where (g + d) % 3 = 0;
insert into private.ai_usage values (pg_temp.u(1050), pg_temp.d0(), 44), (pg_temp.u(1051), pg_temp.d0() - 2, 41), (pg_temp.u(1052), pg_temp.d0() - 9, 41);
-- เครื่องที่รับแจ้งเตือน
insert into public.push_subs (endpoint, user_id, p256dh, auth, created_at) select case g % 7 when 0 then 'fcm:' || repeat('a', 30) || g when 1 then 'https://updates.push.services.mozilla.com/x' || g when 2 then 'https://web.push.apple.com/x' || g when 3 then 'https://web.push.apple.com/x' || g else 'https://fcm.googleapis.com/fcm/send/x' || g end, pg_temp.u(1000 + g), 'k', 'a', now() - make_interval(hours => g * 11) from generate_series(1, 70) g where g <> 50;
insert into public.push_sent (user_id, slot, local_date, sent_at) values (pg_temp.u(1007), 't:x', pg_temp.d0(), now() - interval '2 hours');
-- ผลส่งย้อนหลัง + รอบล่าสุดที่ pg_net ยังเก็บคำตอบไว้
insert into private.push_days (day, rounds, bad, sent, gone, failed) select pg_temp.d0() - g, 288, g % 3, 180 + (g * 41) % 70, g % 4, 3 + (g * 7) % 9 from generate_series(1, 13) g;
insert into private.push_fails values (pg_temp.d0() - 1, 'fcm-key', 21), (pg_temp.d0() - 2, 'timeout', 6), (pg_temp.d0() - 3, 'web 403', 3);
delete from net._http_response; update private.hub_clock set at = now() - interval '6 hours';
insert into net._http_response (id, status_code, content, timed_out, created) select 100 + g, 200, '{"checked":9,"sent":4,"gone":1,"skipped":0,"errors":["error fcm-not-configured"]}', false, now() - make_interval(mins => g * 5) from generate_series(1, 10) g;
insert into net._http_response (id, status_code, content, timed_out, created) values (200, null, null, true, now() - interval '70 minutes'), (201, 200, '{"ok":true}', false, now() - interval '71 minutes'), (202, 200, 'ไม่ใช่ json', false, now() - interval '72 minutes');
-- ขนาด 30 วัน + รูป
insert into private.size_days (day, db, files, mau, devices) select pg_temp.d0() - g, z.db - g * 300000, (300 - g) * 1048576::bigint, 460 - g, 66 - g from generate_series(1, 30) g, (select db from private.size_days limit 1) z;
insert into storage.objects (bucket_id, name, owner_id, metadata) select 'attachments', pg_temp.u(1000 + g) || '/f' || g, pg_temp.u(1000 + g)::text, '{"size": 5242880}' from generate_series(1, 62) g;
insert into cron.job_run_details (jobid, status, start_time, return_message) select j.jobid, case when j.jobname = 'sabaii-purge-room-mutes' and g = 1 then 'failed' else 'succeeded' end, now() - make_interval(hours => g * 24 - 20), case when g = 1 then 'ERROR: canceling statement, kid@school.test' end from cron.job j, generate_series(6, 1, -1) g where j.jobname <> 'sabaii-push-reminders';
insert into cron.job_run_details (jobid, status, start_time) select j.jobid, 'succeeded', now() - make_interval(mins => g * 5) from cron.job j, generate_series(300, 1, -1) g where j.jobname = 'sabaii-push-reminders';
insert into cron.job_run_details (jobid, status, start_time) select j.jobid, 'succeeded', now() - interval '20 minutes' from cron.job j where j.jobname = 'sabaii-hub-collect';
