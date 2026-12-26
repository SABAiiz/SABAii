#!/bin/sh
# รูปจาก Pexels (Pexels License: ใช้ฟรีเชิงพาณิชย์ได้) → build/ph
cd "$(dirname "$0")" && mkdir -p build/ph && cd build/ph
g() { curl -sf -m 40 -o "$1.src" "https://images.pexels.com/photos/$2/pexels-photo-$2.jpeg?auto=compress&w=$3"; }
g phy 5185093 1500 & g eng 6929185 3600 & g mat 6256258 3000 & g che 22690750 3000 & g she 6238039 1200 & g cal 5877591 2400 & g grd 207756 2000 & wait
convert phy.src -resize 1500x -quality 92 phy.jpg
convert eng.src -crop 870x1470+740+240 +repage -quality 92 eng.jpg
convert mat.src -crop 1360x2000+660+0 +repage -quality 92 mat.jpg
for n in che she cal grd; do convert $n.src -resize 1200x1440^ -gravity $([ $n = cal ] && echo East || echo center) -extent 1200x1440 -quality 90 $n.jpg; done
rm -f *.src
# ฉากหลังเบลอสามสี
for n in phy eng mat; do convert $n.jpg -resize 480x -gravity center -crop 480x282+0+0 +repage -blur 0x14 -modulate 100,135 -resize 1920x -quality 90 $n-blur.jpg; done
