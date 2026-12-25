#!/bin/bash
# เสียงดิบจาก ElevenLabs → voice.m4a : เร่ง 1.15 เท่า (เสียงไม่แหลม) + เว้น 1 วิ ก่อน "ตั้งแต่วันนั้น" ให้เห็นแอปทัน
# เปลี่ยนเลขแล้วต้องแก้ SP / CUT / GAP ใน clip.html ให้ตรงกัน
SP=1.15; CUT=32.9; GAP=1; cd "$(dirname "$0")"
ffmpeg -v error -y -i voice-raw.mp3 -filter_complex "[0:a]asplit[x][y];[x]atrim=0:$CUT,atempo=$SP,apad=pad_dur=$GAP[p];[y]atrim=$CUT,asetpts=PTS-STARTPTS,atempo=$SP[q];[p][q]concat=n=2:v=0:a=1[o]" -map '[o]' -c:a aac -b:a 160k voice.m4a
ffprobe -v error -show_entries format=duration -of csv=p=0 voice.m4a
