#!/bin/sh
# วิดีโอจริง Apollo 15 จาก NASA (สาธารณสมบัติ) → build/v/a (ถือค้อนกับขนนก) build/v/b (ตอนปล่อย)   · SRC=<โฟลเดอร์> ใช้ไฟล์ที่โหลดไว้แล้ว
S=${SRC:-build/src}; F=AS15_Ham_feath_drop3.mp4; mkdir -p "$S" build/v/a build/v/b
[ -s "$S/$F" ] || curl -fsSL -o "$S/$F" "https://nssdc.gsfc.nasa.gov/planetary/image/$F"
x() { ffmpeg -v error -y -ss $2 -t $3 -i "$S/$F" -vf "yadif,fps=30,crop=704:470:8:4,hqdn3d=3:3:4:4,scale=1920:1410:flags=lanczos,unsharp=7:7:0.5,eq=contrast=1.08:saturation=1.1" -q:v 3 build/v/$1/%03d.jpg; }
x a 33 6 & x b 55 7 & wait
