#!/bin/sh
# คลิป 008 ทั้งขั้นตอน: sh clips/008-launch/build.sh  (ครั้งแรก: fetch.sh แล้วถ่ายจอแอปด้วย ../006-film/capture.cjs --parts / --notes ดู README)
set -e; cd "$(dirname "$0")"; sh assets.sh; rm -rf build/frames; for i in 0 1 2 3; do node render.cjs --part $i/4 & done; wait; python3 score.py build/cues.json build/audio.wav
python3 - <<'P'
import glob,os,collections
from concurrent.futures import ProcessPoolExecutor as E
import numpy as np
from PIL import Image
g=collections.defaultdict(list)
for f in sorted(glob.glob('build/frames/*-*.jpg')): g[f.rsplit('-',1)[0]].append(f)
def avg(kv):
    a=np.mean([np.asarray(Image.open(f),dtype=np.float32) for f in kv[1]],0); Image.fromarray(np.uint8(a+.5)).save(kv[0]+'.jpg',quality=95,subsampling=0); [os.remove(f) for f in kv[1]]
with E(4) as p: list(p.map(avg,g.items()))
P
G=$(ffmpeg -hide_banner -i build/audio.wav -af ebur128 -f null - 2>&1 | awk '/^    I:/{v=$2} END{print -14-v}')
ffmpeg -v error -y -framerate 60 -i build/frames/%04d.jpg -i build/audio.wav -af "volume=${G}dB,alimiter=limit=0.8:level=false,aresample=48000" -vf "scale=out_color_matrix=bt709:out_range=tv,noise=alls=2:allf=t,format=yuv420p" -c:v libx264 -preset fast -crf 17 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 256k -movflags +faststart -shortest 008-launch.mp4
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate -of compact 008-launch.mp4
