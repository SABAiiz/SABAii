-- SABAii 0.68.0: รูปโปรไฟล์เหลือกติกาชุดเดียว (รวมสองสายที่เขียนแยกกัน: 20261213_0030_avatars กับ 20261214_0028_avatars)
-- ต้องรันหลังทั้งสองไฟล์นั้น และหลัง 20261213_0028_hardening_followup · รันซ้ำได้
-- แอป 0.68 ใช้ได้ทั้งก่อนและหลังรันไฟล์นี้ (cloud.js linkAvatar: มี profile_set_avatar = ใช้ · ไม่มี = แก้ avatar_url ตรงแบบเดิม)
--
-- ทำไม: policy "avatars: upload own" ของ 0028_avatars ดูแค่โฟลเดอร์ → อัปโหลดได้ไม่จำกัดจำนวนในบัคเก็ตที่เปิดสาธารณะ
--   เหลือ "avatars: insert own" (ชื่อไฟล์ตรงแบบ + ไม่เกิน 20 ไฟล์ต่อวัน) ของ 0030_avatars ตัวเดียว

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars: upload own" on storage.objects;
drop policy if exists "avatars: list own" on storage.objects;
drop policy if exists "avatars: delete own" on storage.objects;
create policy "avatars: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and owner_id = (select auth.uid())::text);

-- เพิ่ม: p_path = '' → ไม่ใช้รูปเลย ("ไม่ใช้รูป" ในหน้าแก้โปรไฟล์ เดิมมีแค่ null = กลับไปใช้รูปจาก Google)
create or replace function public.profile_set_avatar(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v text;
begin
  if me is null then raise exception 'ยังไม่ได้เข้าสู่ระบบ' using errcode = '28000'; end if;
  if p_path is null then
    select private.meta_avatar(u.raw_user_meta_data) into v from auth.users u where u.id = me;
  elsif p_path <> '' then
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
