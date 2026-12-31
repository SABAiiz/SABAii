# render.sh : เรนเดอร์เฉพาะชิ้นที่ยังไม่มี ทีละ 4 ตัว → build/out.mp4 + build/ep1.mp4 …   (~12 นาทีต่อคลิป 10 นาที · รันเบื้องหลัง)
# แก้เฉพาะจุดโดยความยาวไม่เปลี่ยน: ลบ build/part-<เริ่ม>-<จบ>.mp4 (เลขเฟรม 30/วิ) ของช่วงนั้น และ next-… ถ้าคาบเกี่ยว แล้วรันใหม่ · ความยาวเปลี่ยน: ลบทุกชิ้น
D=$(dirname "$(readlink -f "$0")"); [ -s talk.mp4 ] || exit 1
python3 "$D/cut.py" jobs > build/jobs.txt || exit 1
xargs -P4 -L1 sh -c '[ -s "build/$2-$(printf %05d $0)-$(printf %05d $1).mp4" ] || python3 "'"$D"'/cut.py" part $0 $1 $2 || echo FAIL $0' < build/jobs.txt
python3 "$D/cut.py" mix && python3 "$D/cut.py" join && echo OK
