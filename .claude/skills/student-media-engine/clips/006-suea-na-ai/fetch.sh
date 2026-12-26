#!/bin/sh
# ฟุตเทจชุดเดียวกันทั้งคลิป (Pexels · Yan Krukau) คนเดิมห้องเดิม → build/v/ : sh fetch.sh
v() { mkdir -p build/v/$4 build/src; [ -s build/src/$1.mp4 ] || curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2" -q:v 3 build/v/$4/%03d.jpg; }
#  id       เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1
v 8198513  6   4   room   0.28 &
v 8196812  0.5 3.5 look   0.42 &
v 8198515  9   3   girl   0.80 &
v 8196803  0.5 3   laptop 0.35 &
v 8198512  1   3   phone  0.72 &
v 8196802  1   3   beanie 0.50 &
v 8196796  2   3   worry  0.62 &
v 8198509  1   4   friends 0.05 &
wait
