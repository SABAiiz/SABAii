#!/bin/sh
# โหลดฟุตเทจ Pexels ของชุด 100 คลิป แล้วแตกเป็นเฟรม → build/v/<ชื่อ>/001.jpg (30fps ชื่อละ 4 วิ) : sh clips/pack/fetch.sh
cd "$(dirname "$0")" && mkdir -p build/src build/v
while read -r n id ss x; do [ -n "$n" ] && [ "${n#\#}" = "$n" ] && echo "$n $id $ss $x"; done < footage.txt | xargs -P 4 -L 1 sh -c '
  [ -s build/src/$1.mp4 ] || curl -fsSL -m 170 -o build/src/$1.mp4 "https://www.pexels.com/download/video/$1/"
  [ -s build/v/$0/100.jpg ] && exit 0; mkdir -p build/v/$0
  ffmpeg -v error -y -ss $2 -t 4 -i build/src/$1.mp4 -vf "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=bicubic,crop=1080:1920:(iw-1080)*$3:(ih-1920)/2" -q:v 4 build/v/$0/%03d.jpg'
