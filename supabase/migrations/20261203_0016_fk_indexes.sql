-- 0.34.2 index ให้ foreign key ที่ยังไม่มี (Supabase performance advisor: unindexed_foreign_keys 13 จุด)
--   ตอนนี้ผู้ใช้น้อยยังไม่ช้า แต่ลบผู้ใช้/ห้อง (cascade) และ join ตามคอลัมน์เหล่านี้จะสแกนทั้งตารางเมื่อข้อมูลโต
create index if not exists friendships_requested_by on public.friendships (requested_by);
create index if not exists room_card_owners_by on public.room_card_owners (by);
create index if not exists room_card_owners_user on public.room_card_owners (user_id);
create index if not exists room_card_votes_user on public.room_card_votes (user_id);
create index if not exists room_cards_created_by on public.room_cards (created_by);
create index if not exists room_channel_reads_user on public.room_channel_reads (user_id);
create index if not exists room_message_reactions_user on public.room_message_reactions (user_id);
create index if not exists room_messages_best on public.room_messages (best);
create index if not exists room_messages_reply_to on public.room_messages (reply_to);
create index if not exists room_messages_room on public.room_messages (room_id);
create index if not exists rooms_created_by on public.rooms (created_by);
create index if not exists rooms_head on public.rooms (head);
create index if not exists saved_notes_note on public.saved_notes (note_id);
