# ชุดคลิปดอง 100 ตัว (010–109)

| เลข | แนว | บท |
|---|---|---|
| 010–049 | ความรู้ / ชวนสงสัย | `scripts/a-know.mjs` |
| 050–069 | มีม / POV | `scripts/b-meme.mjs` |
| 070–084 | เก่งกับบาส ตอนสั้น | `scripts/c-toon.mjs` |
| 085–109 | โชว์แอป | `scripts/d-app.mjs` |

เพลงสังเคราะห์เอง (`engine/audio.py`) · ตารางโพสต์กับแคปชันอยู่ใน `POSTS.md` · ที่มาของความรู้อยู่ใน `SOURCES.md`

## ทำใหม่ / เพิ่มคลิป
1. `sh clips/pack/fetch.sh` โหลดฟุตเทจ (~2 GB) แล้ว `node clips/pack/frames.mjs` นับเฟรม
2. หน้าจอแอป: `node clips/pack/types.cjs` (ฉากพิมพ์งาน) กับ `sh clips/pack/app.sh` (หน้าจออื่น)
3. เพิ่มบทหนึ่งก้อนใน `scripts/` · แบบฉากมี `hook say num vs meme app toon draw end` (คำอธิบายอยู่ใน `pack.js`)
4. `node clips/pack/render.cjs 010-020 --still` ดูภาพทุกฉากใน `build/still/` คำล้นจะขึ้นเตือนเอง
5. `node clips/pack/render.cjs 010-020` ได้ไฟล์ใน `build/out/` · ทั้งร้อยคลิปราว 25 นาที

## เสียงพากย์
1. บทพูดมาจาก `say.mjs` (แปลงเลขกับสัญลักษณ์เป็นคำอ่าน · ฉากที่อ่านตามจอไม่ได้แก้ใน `SAY`)
2. `python3 clips/pack/tts.py` นับเครดิต · ใส่ `--go` = สร้างเสียงจริง (ต้องมีคีย์ ElevenLabs แพ็กเสียเงิน)
3. `python3 clips/pack/voice.py` ตัดเงียบ ปรับดังเท่ากัน (`--dummy` = เสียงจำลองไว้ลองจังหวะ)
4. `node clips/pack/render.cjs 010-109 --voice` ได้ไฟล์ใน `build/out-voice/` ฉากยืดตามเสียง คำขึ้นตามที่พูด เพลงหรี่ตอนมีคนพูด

## หน้าตารางโพสต์
`node posts.mjs && sh previews.sh && node site.mjs` → `build/site/`
