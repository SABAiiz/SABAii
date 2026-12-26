#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ : sh fetch.sh (รันในโฟลเดอร์คลิปนี้)
v() { mkdir -p build/v/$4 build/src; [ -s build/src/$1.mp4 ] || curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2" -q:v 3 build/v/$4/%03d.jpg; }
#  id       เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1
v 4376879  0.1 2   door   0.35 &
v 37451040 0.5 3.2 hall   0.5 &
v 8198511  1   3.4 class  0.98 &
v 8160066  1.5 3.2 nervous 0.55 &
v 6620652  1   1.6 stare1 0.42 &
v 8198517  0.6 1.6 stare2 0.60 &
v 7322712  3.5 1.8 stare3 0.45 &
v 8447485  4   1.8 mirror 0.98 &
v 8196806  1   1.8 worry  0.62 &
v 6929046  0   1.9 phone  0.5 &
v 853957   0.3 3.5 cross  0.35 &
wait
