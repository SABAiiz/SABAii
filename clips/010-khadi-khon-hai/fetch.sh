#!/bin/sh
# โหลดฟุตเทจจาก Pexels แล้วแตกเป็นเฟรม → build/v/ :  sh fetch.sh   (รันในโฟลเดอร์คลิปนี้)
v() { mkdir -p build/v/$4 build/src; [ -s build/src/$1.mp4 ] || curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2$6" -q:v 3 build/v/$4/%03d.jpg; }
v 6650212  2 5 forest 0.5 &
v 1580505  3 4 desks  0.4 &
v 9213747  7.5 5 orange 0.47 &
v 17029770 1 5 tortie 0.5 &
v 7691953  9 5 ginger 0.5 &
v 6041822  5.8 5 tabby  0.57 &
v 6376548  25 5 tuxedo 0.6 &
wait
