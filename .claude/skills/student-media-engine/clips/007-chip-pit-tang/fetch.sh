#!/bin/sh
# ฟุตเทจชุดเดียวกัน (Pexels) คนเดิม ออฟฟิศเดิม → build/v/ : sh fetch.sh
v() { mkdir -p build/v/$4; [ -s build/src/$1.mp4 ] || { mkdir -p build/src; curl -fsSL -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"; }
  ffmpeg -v error -y -ss $2 -t $3 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*$5:(ih-1920)/2,eq=brightness=0.05:gamma=1.12:saturation=1.15" -q:v 3 build/v/$4/%03d.jpg; }
#  id       เริ่ม ยาว ชื่อ   ครอปซ้าย-ขวา 0–1
v 8102912  0.5 3.5 work  0.27 &
v 8103036  10  3.5 think 0.49 &
v 8103036  20.5 3  smile 0.56 &
v 8103036  8   3.5 two   0.76 &
v 8103037  7.5 4   board 0.68 &
v 8103039  14.5 3.5 paper 0.47 &
v 8103055  16  4   tell  0.5 &
# ภาพก้มหน้าคิด: ช่วงใช้ได้สั้น เลยทำช้าลง 4 เท่า
( mkdir -p build/v/down; [ -s build/src/8103035.mp4 ] || curl -fsSL -o build/src/8103035.mp4 "https://www.pexels.com/download/video/8103035/"
  ffmpeg -v error -y -ss 1 -t 0.7 -i build/src/8103035.mp4 -vf "crop=ih*9/16:ih:(iw-ih*9/16)*0.64:0,setpts=4*PTS,minterpolate=fps=30:mi_mode=mci,scale=1080:1920:flags=lanczos,eq=brightness=0.05:gamma=1.12:saturation=1.15" -q:v 3 build/v/down/%03d.jpg ) &
wait
