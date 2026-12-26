-- ข้อมูลสมมติสำหรับลองหลังบ้านในเครื่อง (ห้ามรันบนฐานข้อมูลจริง)
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
insert into auth.users (id, email, raw_user_meta_data) select pg_temp.u(g), 'u' || g || '@test.test', jsonb_build_object('full_name', case g when 1 then 'เจ้าของ' else 'นักเรียน ' || g end) from generate_series(1, 260) g;
update public.profiles set role = 'admin' where id = pg_temp.u(1);
update public.profiles p set created_at = now() - make_interval(days => 1 + (right(p.id::text, 4)::int % 14), mins => right(p.id::text, 4)::int * 7 % 300) where right(p.id::text, 4)::int > 6;
update public.profiles set created_at = now() - make_interval(mins => right(id::text, 4)::int % 90) where right(id::text, 4)::int > 246;
update public.profiles set created_at = now() - interval '30 days' where right(id::text, 4)::int <= 160;
-- ใช้งาน 15 วัน (ให้ทุกวันมีคนถึงเวลานี้พอ ๆ กัน)
insert into private.daily_activity (day, user_id, first_at, version)
select d::date, pg_temp.u(g), least(now(), (d::date::timestamp + (now() at time zone 'Asia/Bangkok')::time * ((g % 97) / 97.0)) at time zone 'Asia/Bangkok'), case when d::date = (now() at time zone 'Asia/Bangkok')::date then '0.99.45' else '0.99.44' end
from generate_series((now() at time zone 'Asia/Bangkok')::date - 15, (now() at time zone 'Asia/Bangkok')::date, interval '1 day') d, generate_series(1, 260) g where (g * 7 + extract(day from d)::int * 13) % 100 < 74 on conflict do nothing;
insert into private.version_users (version, user_id, first_at)
select v, pg_temp.u(g), t + make_interval(secs => g * 9) from (values ('0.99.41', now() - interval '26 hours', 120), ('0.99.42', now() - interval '22 hours', 90), ('0.99.43', now() - interval '18 hours', 110), ('0.99.44', now() - interval '14 hours', 170), ('0.99.45', now() - interval '3 hours', 180)) x(v, t, c), generate_series(1, 200) g where g <= c;
insert into public.items (user_id, kind, id, data, updated_at)
select pg_temp.u(1 + n % 250), 'task', 't' || d || '-' || n, jsonb_build_object('created_at', to_char((now() - make_interval(days => d, mins => n % 160)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), now() - make_interval(days => d)
from generate_series(0, 14) d, generate_series(1, 260) n where n < 200 + (d * 37) % 60;
-- บั๊ก
create function pg_temp.bug(m text, s text, r text, v text, ago interval, p int, a text) returns void language sql as $$
  insert into public.client_errors (at, user_id, version, route, message, stack, ua, online, sig) values (now() - ago, case when p > 0 then pg_temp.u(p) end, v, r, m, s, a, true, private.bug_sig(m, s)) $$;
\set iphone '''Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1'''
\set android '''Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'''
select pg_temp.bug('TypeError: Cannot read properties of null (reading ''getBoundingClientRect'')', E'at bindCal (src/features/home.js:812:21)\nat renderHome (src/features/home.js:793:5)\nat toggleCal (src/features/home.js:804:3)', 'home', '0.99.45', make_interval(mins => 5 + n * 7), 1 + n % 14 + 1, case when n % 14 < 9 then :iphone else :android end) from generate_series(0, 22) n;
select pg_temp.bug('QuotaExceededError: The quota has been exceeded.', E'at put (src/data/db.js:78:9)\nat putAttachment (src/data/store.js:204:3)', 'home', v, h, p, :android) from (values ('0.99.41', interval '25 hours', 31), ('0.99.41', interval '24.5 hours', 32), ('0.99.44', interval '9 hours', 33), ('0.99.44', interval '8 hours', 34), ('0.99.45', interval '70 minutes', 35), ('0.99.45', interval '50 minutes', 36), ('0.99.45', interval '21 minutes', 33)) x(v, h, p);
select pg_temp.bug('UnknownError: Connection to Indexed Database server lost. Refresh the page to try again', E'at get (src/data/db.js:71:9)', 'tasks', '0.99.4' || (1 + n % 5), make_interval(hours => 25 - (n % 5) * 5, mins => n), 40 + n, :iphone) from generate_series(0, 14) n;
select pg_temp.bug('TypeError: Failed to fetch dynamically imported module: /app/src/features/chat.js', E'at open (src/features/room.js:1287:14)', 'room', '0.99.4' || (1 + n % 3), make_interval(hours => 23, mins => n * 20), case when n = 7 then 0 else 60 + n end, :android) from generate_series(0, 7) n;
insert into private.bug_days values ((now() at time zone 'Asia/Bangkok')::date - 12, private.bug_sig('UnknownError: Connection to Indexed Database server lost. Refresh the page to try again', 'at get (src/data/db.js:71:9)'), '0.98.2', 6, 5);
insert into private.hit_days select d::date, 2 + extract(day from d)::int % 3 from generate_series((now() at time zone 'Asia/Bangkok')::date - 14, (now() at time zone 'Asia/Bangkok')::date - 6, interval '1 day') d;
insert into private.bug_marks (sig, state, fixed_in, message, at) values (private.bug_sig('QuotaExceededError: The quota has been exceeded.', 'at put (src/data/db.js:78:9)'), 'fixed', '0.99.42', 'QuotaExceededError', now() - interval '20 hours');
-- รายงาน
insert into public.rooms (id, name, code, created_by) values (pg_temp.u(9001), 'ม.2/4 ภาษาไทย', 'KRTHAN', pg_temp.u(2));
insert into public.room_members (room_id, user_id, joined_at) select pg_temp.u(9001), pg_temp.u(g), now() - interval '20 days' from generate_series(2, 12) g;
insert into public.room_channels (id, room_id, name) values (pg_temp.u(9002), pg_temp.u(9001), 'คุยเล่น');
insert into public.room_messages (id, room_id, channel_id, user_id, body, photo, created_at) values (pg_temp.u(9003), pg_temp.u(9001), pg_temp.u(9002), pg_temp.u(5), 'เธอมันน่ารำคาญ ไม่ต้องมาโรงเรียนก็ได้', pg_temp.u(9001) || '/pic.jpg', now() - interval '1 hour');
insert into public.room_cards (id, room_id, created_by, title, subject, state, created_at) values (pg_temp.u(9004), pg_temp.u(9001), pg_temp.u(6), 'รับทำการบ้าน ทักมาเลย', 'ภาษาไทย', 'live', now() - interval '1 day');
insert into storage.objects (bucket_id, name, owner_id) values ('room-photos', pg_temp.u(9001) || '/pic.jpg', pg_temp.u(5)::text);
insert into cron.job_run_details (jobid, status, start_time) select jobid, 'succeeded', now() - case when jobname = 'sabaii-push-reminders' then interval '2 minutes' else interval '10 hours' end from cron.job;
insert into net._http_response (id, status_code, timed_out, created) select g, 200, false, now() - make_interval(mins => g * 5) from generate_series(1, 11) g;
