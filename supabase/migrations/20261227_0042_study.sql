-- SABAii 0.99.90: แบบสอบถาม "เสียงนักเรียน" (/study/) เก็บในฐานข้อมูลเดียวกับแอป + ดูผลใน /hub/ › ความเห็น
-- รันซ้ำได้ · เพิ่มอย่างเดียว ไม่แก้ของเดิม · ต้องรัน 0033 มาก่อน · คำตอบชุดเก่ายังอยู่โปรเจกต์เดิม (ดูที่ /study/#team)
--   study_send() = ใครก็ส่งได้ (ไม่ต้องมีบัญชี) · ไม่จดว่าบัญชีไหนส่ง · hub_study() = อ่านได้เฉพาะผู้ดูแลระบบ
--   กันยิงรัว: ที่มาเดียวกัน 60 ชุด/10 นาที (ทั้งห้องใช้ไวไฟโรงเรียนเดียวกันได้) · รวมทุกคน 300 ชุด/10 นาที
create table if not exists private.study_answers (
  id      bigint      generated always as identity primary key,
  at      timestamptz not null default now(),
  source  text        check (char_length(source) <= 40),
  answers jsonb       not null check (jsonb_typeof(answers) = 'object' and char_length(answers::text) <= 12000),
  contact text        check (char_length(contact) <= 120)
);
create index if not exists study_answers_at on private.study_answers (at desc);
-- ที่มา = แฮชของ IP + วันที่ ไม่เก็บ IP จริง ไม่ผูกกับคำตอบ และลบทิ้งใน 1 วัน
create table if not exists private.study_hits (src text not null, at timestamptz not null default now());
create index if not exists study_hits_at on private.study_hits (at);
alter table private.study_answers enable row level security;
alter table private.study_hits enable row level security;
revoke all on private.study_answers, private.study_hits from public, anon, authenticated;

create or replace function public.study_send(p_answers jsonb, p_source text default null, p_contact text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare hd jsonb; ip text; s text;
begin
  if jsonb_typeof(p_answers) is distinct from 'object' or p_answers = '{}'::jsonb or char_length(p_answers::text) > 12000 then
    raise exception 'อ่านคำตอบไม่ได้' using errcode = '22023';
  end if;
  begin hd := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hd := null; end;
  ip := btrim(coalesce(hd->>'cf-connecting-ip', hd->>'x-real-ip', split_part(hd->>'x-forwarded-for', ',', 1), ''));
  s := case when ip = '' then 'unknown' else encode(sha256(convert_to(ip || '|' || current_date::text, 'UTF8')), 'hex') end;
  perform pg_advisory_xact_lock(hashtext('sabaii_study_send'));
  delete from private.study_hits where at < now() - interval '1 day';
  if (select count(*) from private.study_hits where src = s and at > now() - interval '10 minutes') >= 60
    or (select count(*) from private.study_hits where at > now() - interval '10 minutes') >= 300 then
    raise exception 'มีคนส่งพร้อมกันเยอะมาก รออีกสักครู่แล้วส่งใหม่' using errcode = '54000';
  end if;
  insert into private.study_hits (src) values (s);
  insert into private.study_answers (source, answers, contact) values (left(nullif(btrim(p_source), ''), 40), p_answers, left(nullif(btrim(p_contact), ''), 120));
end $$;
revoke all on function public.study_send(jsonb, text, text) from public;
grant execute on function public.study_send(jsonb, text, text) to anon, authenticated;

create or replace function public.hub_study()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.hub_need_admin();
  return jsonb_build_object('now', now(), 'total', (select count(*) from private.study_answers),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('at', z.at, 'source', z.source, 'answers', z.answers, 'contact', z.contact) order by z.id desc), '[]'::jsonb)
      from (select * from private.study_answers order by id desc limit 2000) z));
end $$;
revoke all on function public.hub_study() from public, anon;
grant execute on function public.hub_study() to authenticated;
