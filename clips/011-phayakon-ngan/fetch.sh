#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ :  sh fetch.sh   (รันในโฟลเดอร์คลิปนี้)
v() { mkdir -p build/v/$4 build/src; [ -s build/src/$1.mp4 ] || curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2$6" -q:v 3 build/v/$4/%03d.jpg; }
v 27583824 1 5 storm  0.4 &
v 7573293  1 5 city   0.3 &
v 5116865  5 5 bolt   0.5 &
v 1730394  5 5 palm   0.35 &
v 19434489 3 5 palm2  0.5 &
v 17029770 1 5 tortie 0.5 &
wait
