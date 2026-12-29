#!/bin/sh
# รูปจริงของเหตุการณ์ (สาธารณสมบัติ) อยู่ใน photos/ แล้ว · ขยายให้คมพอใช้ในคลิป → build/ph/
mkdir -p build/ph; for f in photos/*.jpg; do ffmpeg -v error -y -i "$f" -vf "hqdn3d=4:4,scale=iw*3:ih*3:flags=lanczos,unsharp=9:9:0.35,format=gray" -q:v 2 build/ph/$(basename "$f"); done
