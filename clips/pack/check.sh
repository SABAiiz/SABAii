#!/bin/sh
# ตรวจ mp4 ที่เรนเดอร์แล้ว: ขนาด fps ความยาวภาพ/เสียง ความดัง · sh clips/pack/check.sh [ไฟล์…]
cd "$(dirname "$0")"; [ $# -gt 0 ] || set -- build/out/*.mp4
one() { f=$1; v=$(ffprobe -v error -select_streams v -show_entries stream=width,height,r_frame_rate,duration -of csv=p=0 "$f"); a=$(ffprobe -v error -select_streams a -show_entries stream=codec_name,duration -of csv=p=0 "$f")
l=$(ffmpeg -hide_banner -nostats -i "$f" -vn -af ebur128=peak=true -f null - 2>&1 | awk '/I:/{i=$2}/Peak:/{p=$2}END{print i, p}'); echo "$(basename "$f") $v | $a | LUFS/peak $l"; }
for f in "$@"; do one "$f"; done
