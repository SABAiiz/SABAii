#!/bin/sh
# ถ่ายหน้าจอแอปจริงแล้วรวมไว้ที่ build/app (วันที่สมมติ จ. 11 ม.ค. 2570) · รันทีละหน้า อย่ารันพร้อมกันหลายตัว เครื่องช้าแล้วหน้าแนะนำแอปจะโผล่มาบัง
cd "$(dirname "$0")/../.." && export CLIP_NOW=2027-01-11T09:40:00Z
node clips/006-film/capture.cjs
node clips/006-film/capture.cjs --run clips/008-launch/capture.cjs
D=clips/pack/build/app; mkdir -p $D/notes; for a in pull swipe1 up; do node clips/006-film/capture.cjs --notes $D/notes light $a; done
mkdir -p $D && cp clips/008-launch/build/app/*.jpg $D/
for f in cal notebook sketch notify people camera camera2 note3 me2; do cp clips/006-film/build/app/$f.jpg $D/; done
cp icon-512.png $D/icon.png
convert $D/qr.jpg -crop 906x1272+132+528 +repage -background white -gravity center -extent 906x1360 -quality 95 $D/qr-card.jpg
