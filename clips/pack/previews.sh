#!/bin/sh
# ปกกับวิดีโอตัวอย่างเล็กสำหรับหน้าตารางโพสต์ · sh clips/pack/previews.sh
cd "$(dirname "$0")"; mkdir -p build/site/v build/site/t
ls build/out-voice/*.mp4 | xargs -P 3 -I{} sh -c 'i=$(basename {} | cut -c1-3); [ build/site/v/$i.mp4 -nt {} ] || { ffmpeg -v error -y -threads 2 -i {} -vf scale=360:-2 -c:v libx264 -preset veryfast -crf 29 -c:a aac -b:a 64k -movflags +faststart build/site/v/$i.mp4; ffmpeg -v error -y -ss 1.6 -i {} -frames:v 1 -vf scale=360:-2 -q:v 5 build/site/t/$i.jpg; }'
