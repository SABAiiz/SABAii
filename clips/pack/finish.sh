#!/bin/sh
# หลังเรนเดอร์ครบ: ตารางโพสต์ + ปก/ตัวอย่าง + หน้าเว็บ + zip แยกแนว · sh clips/pack/finish.sh
cd "$(dirname "$0")"; n=$(ls build/out-voice/*.mp4 | wc -l); [ "$n" = 100 ] || { echo "มีแค่ $n คลิป"; exit 1; }
node posts.mjs >/dev/null && sh previews.sh && node site.mjs; rm -rf build/zip; mkdir -p build/zip; cd build/out-voice
z() { o=$1; shift; zip -q -0 "../zip/$o.zip" $(for i in $(seq $1 $2); do ls $(printf %03d $i)-*.mp4; done); }
z sabaii-1-khwamru-010-029 10 29 & z sabaii-2-khwamru-030-049 30 49 & z sabaii-3-meme-050-069 50 69 & z sabaii-4-kengbas-070-084 70 84 & z sabaii-5-app-085-109 85 109 & wait; ls -la ../zip; du -sh ../site
