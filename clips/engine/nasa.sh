#!/bin/sh
# ดึงวิดีโอ NASA เฉพาะช่วงแล้วแตกเป็นเฟรม: sh engine/nasa.sh <คลิป/build/v/ชื่อ> "<nasa_id>" <เริ่ม วิ> <ยาว วิ> "<ffmpeg vf>"  · หา id: images-api.nasa.gov/search?media_type=video&q=…
id=$(python3 -I -c 'import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))' "$2"); mkdir -p "$1"
[ -n "$HTTPS_PROXY" ] && P="-http_proxy $HTTPS_PROXY"
ffmpeg -v error -y $P -tls_verify 1 -ca_file "${CA:-/etc/ssl/certs/ca-certificates.crt}" -ss "$3" -t "$4" -i "https://images-assets.nasa.gov/video/$id/$id~orig.mp4" -an -vf "fps=30,${5:-scale=1280:-2}" -q:v 3 "$1/%03d.jpg"
