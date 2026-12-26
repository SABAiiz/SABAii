#!/bin/sh
# ตัดชิ้นภาพจากจอแอปจริงที่ capture.cjs ถ่ายไว้ (แท็บวิชา · งานที่ได้จากการฟัง · ไอคอนแอป)
cd "$(dirname "$0")/build/app"
convert libA0.jpg -crop 1044x114+0+405 +repage -quality 95 tabsA.jpg; convert libB0.jpg -crop 1044x114+0+405 +repage -quality 95 tabsB.jpg
convert listen.jpg -crop 1134x303+18+1299 +repage -quality 95 got0.jpg; convert listen.jpg -crop 1134x250+18+1602 +repage -quality 95 got1.jpg
n=0; for p in 60+915 60+453 600+915 600+453; do convert home.jpg -crop 510x433+$p +repage -quality 95 t$n.jpg; n=$((n+1)); done  # พิมพ์ พูด ถ่ายรูป แนบรูป
convert qr.jpg -crop 906x1272+132+528 +repage -background white -gravity center -extent 906x1360 -quality 95 qr-card.jpg  # ไม่เอาปุ่มแชร์ของแอปอื่นข้างใต้
cp ../../../../icon-512.png icon.png; cp ../../../006-film/build/app/notify.jpg . 2>/dev/null || true
cd ../.. && python3 qrdots.py
