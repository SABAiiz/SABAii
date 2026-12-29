#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ :  sh fetch.sh   (รันในโฟลเดอร์คลิปนี้ · SRC=<โฟลเดอร์> ใช้ไฟล์ที่โหลดไว้แล้ว)
S=${SRC:-build/src}; mkdir -p "$S"
v() { mkdir -p build/v/$4; [ -s "$S/$1.mp4" ] || curl -fsSL -o "$S/$1.mp4" "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i "$S/$1.mp4" -vf "${6}fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2" -q:v 3 build/v/$4/%03d.jpg; }
#  id      เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1 · ตัดภาพก่อน (ไม่บังคับ)
v 6672265  2 5   sleep  0.62 &
v 6672257  8 5   chin   0.72 &
v 6672265  2 5   drool  0.5 "crop=iw*0.26:ih*0.8:iw*0.44:ih*0.2," &
v 34426516 3 5   cloud  0.5 "crop=iw*0.6:ih*0.6:0:ih*0.4," &
wait
v 3723456  2 5   cabin  0.4 &
v 3196425  10 5  board  0.45 &
v 4247483  64 5  land   0.3 &
wait
v 1580505  3 5   desks  0.4 &
v 6269161  2 5   walk   0.6 &
wait
