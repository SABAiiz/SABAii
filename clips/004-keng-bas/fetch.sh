#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ :  sh fetch.sh   (รันในโฟลเดอร์คลิปนี้)
v() { mkdir -p build/v/$4 build/src; [ -s build/src/$1.mp4 ] || curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2$6" -q:v 3 build/v/$4/%03d.jpg; }
v 6943544  3 3.4 bed   0.62 ,gblur=sigma=9 &
v 33942937 2 3   text  0.4 ,gblur=sigma=9 &
v 31948458 1 3   lamp  0.8 &
wait
