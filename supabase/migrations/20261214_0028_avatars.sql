-- SABAii 0.58.1: รูปโปรไฟล์ที่เลือกเอง (เจ้าของ: "โปรไฟล์ก็โปรไฟล์เรา เปลี่ยนเลือกได้หมด")
--   Storage "avatars" (สาธารณะ อ่านได้ด้วยลิงก์ · เพื่อนในห้องเห็นรูปผ่าน profiles.avatar_url)
--   ไฟล์อยู่ที่ <user id>/<เวลา>.jpg · เจ้าของเท่านั้นที่อัปโหลด/ลบได้ · ไม่เกิน 512 KB · JPEG/WebP
--   แอปตัดเป็นสี่เหลี่ยม 512px ก่อนส่ง · private.avatar_ok (0026) รับลิงก์ supabase.co/storage/v1 อยู่แล้ว

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars: upload own" on storage.objects;
create policy "avatars: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists "avatars: delete own" on storage.objects;
create policy "avatars: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists "avatars: list own" on storage.objects;
create policy "avatars: list own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
