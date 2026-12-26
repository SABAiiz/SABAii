#!/bin/sh
# จาก 008-launch.mp4 → รุ่นไม่มีเพลง (เหลือเสียงประกอบ) และรุ่นเงียบสนิท · ภาพเดิมไม่บีบซ้ำ
set -e; cd "$(dirname "$0")"; python3 score.py build/cues.json build/sfx.wav --sfx
G=$(ffmpeg -hide_banner -nostats -i build/sfx.wav -af ebur128 -f null - 2>&1 | awk '/^    I:/{v=$2} END{print -20-v}')
ffmpeg -v error -y -i 008-launch.mp4 -i build/sfx.wav -map 0:v -map 1:a -c:v copy -af "volume=${G}dB,alimiter=limit=0.8:level=false,aresample=48000" -c:a aac -b:a 256k -movflags +faststart 008-launch-sfx.mp4
ffmpeg -v error -y -i 008-launch.mp4 -map 0:v -c copy -movflags +faststart 008-launch-silent.mp4
