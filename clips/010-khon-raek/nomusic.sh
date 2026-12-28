#!/bin/sh
# รุ่นไม่มีเพลง เหลือแต่เสียงประกอบ (ใส่เสียงฮิตเองในแอปตอนโพสต์): เรนเดอร์คลิปก่อน แล้ว sh nomusic.sh
cd "$(dirname "$0")"
python3 -c "import json;d=json.load(open('build/cues.json'));d['cues']=[c for c in d['cues'] if not c[1].startswith('m-')];json.dump(d,open('build/cues-nm.json','w'))"
python3 ../engine/audio.py build/cues-nm.json build/nm.wav
ffmpeg -v error -y -i 010-khon-raek.mp4 -i build/nm.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000 -c:a aac -b:a 192k -movflags +faststart -shortest 010-khon-raek-nomusic.mp4
