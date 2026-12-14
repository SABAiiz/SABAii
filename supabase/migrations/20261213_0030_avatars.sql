-- SABAii 0.53.71: รูปโปรไฟล์ของตัวเอง (เจ้าของ: ตั้งรูปโปรไฟล์ได้ + ปรับรูปก่อนใช้ แบบแอปทั่วไป)
-- ต้องรันหลัง 0026 ของ main (avatar_ok: รับลิงก์ Storage ของโปรเจกต์นี้) และ 0028_hardening_followup (storage_upload_ok) · 0029 ก่อน
--
-- 0028 ข้อ 8 ปิดไม่ให้ผู้ใช้แก้ avatar_url ตรง ๆ (ตั้งเป็นลิงก์เว็บไหนก็ได้ = ติดตาม IP คนที่เห็นรูป) — ยังปิดอยู่เหมือนเดิม
-- ทางเดียวที่เปลี่ยนรูปได้คือ public.profile_set_avatar:
--   รับแค่ path ในบัคเก็ต "avatars" ของตัวเอง ที่อัปโหลดไว้จริง → เขียนเป็นลิงก์ public ของโปรเจกต์นี้เท่านั้น
--   p_path = null → กลับไปใช้รูปจาก Google/Facebook (ผ่าน private.meta_avatar ตัวเดิม)
-- บัคเก็ต public: ทุกที่ที่โชว์หน้าเพื่อนใช้ <img src=avatar_url> อยู่แล้ว (ห้อง แชท เพื่อน) ไม่ต้องแก้ทุกจุด
--   ระดับเดียวกับรูป Google ที่เป็นลิงก์ public อยู่แล้ว · ชื่อไฟล์สุ่ม เดาไม่ได้ · ไม่มี policy select = list ไฟล์ไม่ได้
-- ถ้าย้ายโปรเจกต์ Supabase: แก้ลิงก์ใน private.avatar_base() ให้ตรงโปรเจกต์ใหม่

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.avatar_base() returns text language sql immutable set search_path = '' as $$
  select 'https://mojdvfzalfemenpxsoub.supabase.co/storage/v1/object/public/avatars/'::text;
$$;
revoke all on function private.avatar_base() from public, anon, authenticated;

-- ชื่อไฟล์: <uid ของฉัน>/<สุ่ม>.jpg (ไม่มีรูปย่อ: รูปเต็ม 512px ก็เล็กพอแล้ว)
create or replace function private.avatar_name_ok(p_name text) returns boolean language sql stable set search_path = '' as $$
  select p_name ~ ('^' || (select auth.uid())::text || '/[A-Za-z0-9_-]{6,60}\.jpg$');
$$;
revoke all on function private.avatar_name_ok(text) from public, anon;
grant execute on function private.avatar_name_ok(text) to authenticated;

-- เพดาน: ใช้ private.storage_upload_ok ตัวเดียวกับทุกบัคเก็ต (tests/migrations.test.mjs บังคับ) · เพิ่มกรณี avatars:
--   20 ไฟล์ / 24 ชม. / บัญชี — บัคเก็ตนี้ public จึงนับจำนวนไฟล์ ไม่ใช่ 100 MB ต่อวันแบบรูปในห้อง (กันใช้เป็นที่ฝากไฟล์ฟรี)
--   ส่วนอื่นเหมือน 0028_hardening_followup ทุกตัวอักษร
create or replace function private.storage_upload_ok(p_bucket text, p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select case p_bucket
    when 'attachments' then (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o
      where o.bucket_id = 'attachments' and o.owner_id = (select auth.uid())::text) < 500 * 1024 * 1024
    when 'avatars' then (select count(*) from storage.objects o
      where o.bucket_id = 'avatars' and o.owner_id = (select auth.uid())::text and o.created_at > now() - interval '1 day') < 20
    else (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o
      where o.bucket_id = p_bucket and o.owner_id = (select auth.uid())::text and o.created_at > now() - interval '1 day') < 100 * 1024 * 1024
  end
  and (p_name !~ '\.s\.jpg$' or not exists (select 1 from storage.objects f where f.bucket_id = p_bucket
         and f.name = regexp_replace(p_name, '\.s\.jpg$', '.jpg') and f.owner_id is distinct from (select auth.uid())::text));
$$;
revoke all on function private.storage_upload_ok(text, text) from public, anon;
grant execute on function private.storage_upload_ok(text, text) to authenticated;

drop policy if exists "avatars: insert own" on storage.objects;
create policy "avatars: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and private.avatar_name_ok(name) and private.storage_upload_ok(bucket_id, name));
-- ไม่มี update (อัปทับไม่ได้) · select เฉพาะไฟล์ของตัวเอง: Storage API ลบไฟล์ได้ต้องมีทั้ง select + delete
--   (ไม่มี select = ลบรูปเก่า/ลบบัญชีแล้วรูปค้างอยู่บนลิงก์ public ตลอดไป) · คนอื่นเปิดรูปผ่านลิงก์ public ที่ไม่ดู RLS — list ของคนอื่นไม่ได้
drop policy if exists "avatars: read own" on storage.objects;
create policy "avatars: read own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and owner_id = (select auth.uid())::text);
drop policy if exists "avatars: delete own" on storage.objects;
create policy "avatars: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and owner_id = (select auth.uid())::text);

create or replace function public.profile_set_avatar(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v text;
begin
  if me is null then raise exception 'ยังไม่ได้เข้าสู่ระบบ' using errcode = '28000'; end if;
  if p_path is null then
    select private.meta_avatar(u.raw_user_meta_data) into v from auth.users u where u.id = me;
  else
    if char_length(p_path) > 200 or not private.avatar_name_ok(p_path)
       or not exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = p_path and o.owner_id = me::text) then
      raise exception 'รูปโปรไฟล์ไม่ถูกต้อง' using errcode = '22023';
    end if;
    v := private.avatar_base() || p_path;
  end if;
  update public.profiles set avatar_url = v where id = me;
  return v;
end $$;
revoke all on function public.profile_set_avatar(text) from public, anon;
grant execute on function public.profile_set_avatar(text) to authenticated;

-- ตรวจหลังรัน (ควรได้ 1 แถว public = true):
--   select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars';
