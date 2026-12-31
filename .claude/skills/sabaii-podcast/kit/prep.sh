# prep.sh วิดีโอสัมภาษณ์ : → talk.mp4 (30 เฟรมคงที่ ค้นเฟรมได้ตรง) + a48.wav + a16.wav ในโฟลเดอร์งาน (โฟลเดอร์ปัจจุบัน)
# ถ่ายหลายไฟล์: ต่อกันก่อนด้วย ffmpeg -f concat · iPhone HDR (color_transfer=arib-std-b67/smpte2084): แปลงเป็น SDR ก่อน
set -e
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,avg_frame_rate,color_transfer,duration -of default=nw=1 "$1"
ffmpeg -v error -y -i "$1" -map 0:v:0 -vf "fps=30,scale='min(1920,iw)':-2,format=yuv420p" -an -c:v libx264 -preset veryfast -crf 14 -g 30 talk.mp4 &
ffmpeg -v error -y -i "$1" -vn -ac 1 -ar 48000 a48.wav &
ffmpeg -v error -y -i "$1" -vn -ac 1 -ar 16000 -c:a pcm_s16le a16.wav &
wait; ls -la talk.mp4 a48.wav a16.wav
