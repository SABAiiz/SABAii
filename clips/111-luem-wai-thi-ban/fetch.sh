#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ :  sh fetch.sh   (รันในโฟลเดอร์คลิปนี้ · SRC=<โฟลเดอร์> ใช้ไฟล์ที่โหลดไว้แล้ว)
S=${SRC:-build/src}; mkdir -p "$S"
v() { mkdir -p build/v/$4; [ -s "$S/$1.mp4" ] || curl -fsSL -o "$S/$1.mp4" "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i "$S/$1.mp4" -vf "${6}fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2" -q:v 3 build/v/$4/%03d.jpg; }
#  id      เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1
v 5366414  0.5 5 living  0.75 &
v 5734765  1 5   room    0.5 &
v 32192482 1 5   sunrise 0.5 &
v 39704991 2 5   uni     0.7 &
wait
v 4231453  1.5 3.9 tvroom 0.9 &
v 29162583 1 5   market  0.55 &
v 7448475  12 5  pizza   0.4 &
v 3196425  10 5  board   0.45 &
wait
v 9689396  2 5   pool    0.5 &
v 1580505  3 5   desks   0.4 &
v 9615483  0.3 5 bed     0.5 &
wait
