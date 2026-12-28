#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ (วิดีโอไม่ได้เก็บใน git): sh fetch.sh   (รันในโฟลเดอร์คลิปนี้)
v() { mkdir -p build/v/$4 build/src; [ -s build/src/$1.mp4 ] || curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2" -q:v 3 build/v/$4/%03d.jpg; }
#  id      เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1
v 7033786  1 1.2 clock  0.5 &
v 8197034  3 1   phys   0.42 &
v 5897633  2 1   eng    0.5 &
v 8935555  1 2.6 hall   0.5 &
v 855782   2 2.2 aclock 0.5 &
v 33942937 3 1.3 text   0.4 &
v 6943544  4 1.3 bed    0.62 &
v 32203348 2 1.6 silh   0.62 &
v 31948458 1 3   lamp   0.8 &
v 856227   0.7 1.2 fire 0.35 &
v 4812881  3.9 1.4 splash 0.5 &
wait
