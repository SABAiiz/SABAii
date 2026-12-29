#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ :  sh fetch.sh   (รันในโฟลเดอร์คลิปนี้ · SRC=<โฟลเดอร์> ใช้ไฟล์ที่โหลดไว้แล้ว)
S=${SRC:-build/src}; mkdir -p "$S"
v() { mkdir -p build/v/$4; [ -s "$S/$1.mp4" ] || curl -fsSL -o "$S/$1.mp4" "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i "$S/$1.mp4" -vf "${6}fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2" -q:v 3 build/v/$4/%03d.jpg; }
#  id      เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1 · ตัดภาพก่อน (ไม่บังคับ)
v 5734765  1 5   room  0.5 &
v 3545769  3 5   eye1  0.45 &
v 12271148 2.8 3.5 eye2  0.75 &
v 8196806  0 5   exam  0.6 &
wait
