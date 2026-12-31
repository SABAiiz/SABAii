# render.sh [ชิ้น=24] : เรนเดอร์เฉพาะชิ้นที่ยังไม่มี ทีละ 4 ตัว → build/out.mp4   (~11 นาทีต่อคลิป 10 นาที · รันเบื้องหลัง)
# แก้เฉพาะจุดโดยความยาวไม่เปลี่ยน: ลบ build/part-NN.mp4 ของช่วงนั้น (NN = เฟรม*24/เฟรมทั้งหมด) แล้วรันใหม่ · ความยาวเปลี่ยน: ลบทุกชิ้น
D=$(dirname "$(readlink -f "$0")"); Q=${1:-24}; [ -s talk.mp4 ] || exit 1
seq 0 $((Q-1)) | xargs -P4 -I@ sh -c '[ -s build/part-$(printf %02d @).mp4 ] || python3 "'"$D"'/cut.py" part @/'"$Q"' || echo FAIL @'
python3 "$D/cut.py" mix || exit 1
cd build && for i in $(seq 0 $((Q-1))); do printf "file 'part-%02d.mp4'\n" $i; done > parts.txt && ffmpeg -v error -y -f concat -safe 0 -i parts.txt -i mix.m4a -map 0:v -map 1:a -c copy -movflags +faststart out.mp4 && echo "OK build/out.mp4" && ls -la out.mp4
