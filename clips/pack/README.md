# ชุดคลิปดอง 100 ตัว (010–109)

| เลข | แนว | บท |
|---|---|---|
| 010–049 | ความรู้ / ชวนสงสัย | `scripts/a-know.mjs` |
| 050–069 | มีม / POV | `scripts/b-meme.mjs` |
| 070–084 | เก่งกับบาส ตอนสั้น | `scripts/c-toon.mjs` |
| 085–109 | โชว์แอป | `scripts/d-app.mjs` |

ไม่มีเสียงพากย์ เพลงสังเคราะห์เอง (`engine/audio.py`) · ตารางโพสต์กับแคปชันอยู่ใน `POSTS.md` · ที่มาของความรู้อยู่ใน `SOURCES.md`

## ทำใหม่ / เพิ่มคลิป
1. `sh clips/pack/fetch.sh` โหลดฟุตเทจ (~2 GB) แล้ว `node clips/pack/frames.mjs` นับเฟรม
2. หน้าจอแอป: `node clips/pack/types.cjs` (ฉากพิมพ์งาน) กับ `sh clips/pack/app.sh` (หน้าจออื่น)
3. เพิ่มบทหนึ่งก้อนใน `scripts/` · แบบฉากมี `hook say num vs meme app toon draw end` (คำอธิบายอยู่ใน `pack.js`)
4. `node clips/pack/render.cjs 010-020 --still` ดูภาพทุกฉากใน `build/still/` คำล้นจะขึ้นเตือนเอง
5. `node clips/pack/render.cjs 010-020` ได้ไฟล์ใน `build/out/` · ทั้งร้อยคลิปราว 25 นาที
