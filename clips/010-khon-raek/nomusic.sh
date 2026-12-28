#!/bin/sh
# รุ่นไม่มีเพลง เหลือเสียงพากย์กับเสียงประกอบ (ใส่เสียงฮิตเองในแอปตอนโพสต์): เรนเดอร์คลิปก่อน แล้ว sh nomusic.sh
cd "$(dirname "$0")"
D=$(python3 -c "import json;d=json.load(open('build/cues.json'));d['cues']=[c for c in d['cues'] if not c[1].startswith('m-')];json.dump(d,open('build/cues-nm.json','w'));print(d['duration'])")
python3 ../engine/audio.py build/cues-nm.json build/nm.wav
ffmpeg -v error -y -i 010-khon-raek.mp4 -i build/nm.wav -i voice.m4a -filter_complex "[2:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,loudnorm=I=-16:TP=-2,aresample=48000,apad,atrim=0:$D,asplit[v][k];[1:a]aresample=48000,volume=.7[m];[m][k]sidechaincompress=threshold=.02:ratio=8:attack=15:release=300[d];[d][v]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]" -map 0:v -map '[a]' -c:v copy -c:a aac -b:a 192k -movflags +faststart -shortest 010-khon-raek-nomusic.mp4
