#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ :  sh fetch.sh   (รันในโฟลเดอร์คลิปนี้)
v() { mkdir -p build/v/$4 build/src; [ -s build/src/$1.mp4 ] || curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2$6" -q:v 3 build/v/$4/%03d.jpg; }
#  id      เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1
v 33847065 1.5 5 meer1  0.5 &
v 11122496 4 4   meer2  0.2 &
v 16610853 1 4   meer3  0.58 &
v 2474636  2 5   seal   0.9 &
wait
v 18233941 0 5   sloth  0.56 &
v 16700822 0 6   wolf   0.43 &
v 7426347  2 3   owl1   0.35 &
v 10133395 2 3   owl2   0.14 &
wait
v 19081244 0 5   owl3   0.4 &
v 13134581 4.6 4 monkey 0.52 &
v 18190739 3 4   meer4  0.5 &
wait
