#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ :  sh fetch.sh   (รันในโฟลเดอร์คลิปนี้ · SRC=<โฟลเดอร์> ใช้ไฟล์ที่โหลดไว้แล้ว)
S=${SRC:-build/src}; mkdir -p "$S"
v() { mkdir -p build/v/$4; [ -s "$S/$1.mp4" ] || curl -fsSL -o "$S/$1.mp4" "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i "$S/$1.mp4" -vf "${6}fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2" -q:v 3 build/v/$4/%03d.jpg; }
h() { mkdir -p build/v/$4; [ -s "$S/$1.mp4" ] || curl -fsSL -o "$S/$1.mp4" "https://www.pexels.com/download/video/$1/"  # ภาพแนวนอนสำหรับจอแบ่งครึ่ง
  ffmpeg -v error -y -ss $2 -t $3 -i "$S/$1.mp4" -vf "fps=30,scale=-2:1000:flags=lanczos,crop=1200:1000:(iw-1200)*$5:0" -q:v 3 build/v/$4/%03d.jpg; }
#  id      เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1 · ตัดภาพก่อน (ไม่บังคับ)
v 8626670  2.4 5   clap   0.6 &
h 8190079  0 5     knead  0.5 &
h 3195294  0 5     dough  0.4 &
wait
v 8523268  0 5     salt   0 "crop=iw*0.53:ih*0.6:0:ih*0.06," &
v 34129124 0 5     flame  0.5 &
v 41757575 1 5     serve  0.5 &
v 39498949 8 5     plate  0.35 &
wait
