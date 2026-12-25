#!/bin/sh
# แพ็กสกิล sabaii-clips + เครื่องมือ + คลิปตัวอย่าง เป็นไฟล์เดียวไปติดตั้งในบัญชี Claude: sh clips/pack-skill.sh [โฟลเดอร์ปลายทาง]
# ต้องเคย capture คลิปตัวอย่างแล้ว (มี build/app)
set -e
R=$(cd "$(dirname "$0")/.." && pwd); OUT=$(mkdir -p "${1:-$R/clips/build}" && cd "${1:-$R/clips/build}" && pwd); X=003-jod-mai-than-real
T=$(mktemp -d); K=$T/sabaii-clips/kit; E=$K/clips/$X
mkdir -p "$E/build/app" "$K/src/styles" "$K/assets/fonts" "$K/assets/landing/photos"
cp "$R/.claude/skills/sabaii-clips/SKILL.md" "$T/sabaii-clips/"
cp -r "$R/clips/engine" "$K/clips/"; find "$K" -name __pycache__ -prune -exec rm -r {} +
cp -r "$R/clips/$X/img" "$R/clips/$X/clip.html" "$R/clips/$X/clip.json" "$R/clips/$X/fetch.sh" "$R/clips/$X/CREDITS.txt" "$E/"
cp "$R/clips/$X/build/shots.json" "$E/build/"
for f in "$R/clips/$X/build/app/"*.jpg; do ffmpeg -nostdin -v error -y -i "$f" -q:v 5 "$E/build/app/$(basename "$f")"; done
cp "$R/src/styles/fonts.css" "$K/src/styles/"; cp "$R"/assets/fonts/anuphan-* "$K/assets/fonts/"; cp "$R/icon-512.png" "$R/PRODUCT.md" "$K/"
for n in chalk sheet notes sticky; do cp "$R/assets/landing/photos/$n.jpg" "$K/assets/landing/photos/"; done; cp "$R/assets/landing/photos/CREDITS.txt" "$K/assets/landing/photos/"
rm -f "$OUT/sabaii-clips.skill"; cd "$T"; python3 -m zipfile -c "$OUT/sabaii-clips.skill" sabaii-clips; rm -r "$T"
du -h "$OUT/sabaii-clips.skill"
