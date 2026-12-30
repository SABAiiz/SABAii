#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ (ไม่ได้เก็บใน git): sh fetch.sh   (รันในโฟลเดอร์คลิปนี้)
v() { mkdir -p build/v/$4 build/src; [ -s build/src/$1.mp4 ] || curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2" -q:v 3 build/v/$4/%03d.jpg; }
#  id      เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1
v 33942937 1   2.6 night 0.32 &
v 6271585  1   2.2 day   0.5 &
wait
