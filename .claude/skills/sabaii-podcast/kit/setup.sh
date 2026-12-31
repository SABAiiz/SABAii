# setup.sh : ลงเครื่องมือครั้งเดียวต่อเครื่อง (โมเดลถอดเสียงไทย ~700 MB, โมเดลจับหน้า ~4 MB) เก็บที่ ~/.cache/sabaii-podcast
set -e
M=${SABAII_MODELS:-$HOME/.cache/sabaii-podcast}; mkdir -p "$M"; cd "$M"
command -v ffmpeg >/dev/null || (apt-get update -qq && apt-get install -y -qq ffmpeg)
python3 -c "import numpy,scipy,cv2,PIL,sherpa_onnx,mediapipe" 2>/dev/null || pip install -q --break-system-packages numpy scipy opencv-python-headless pillow sherpa-onnx mediapipe
[ -s face.task ] || curl -fsSL -o face.task https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
A=sherpa-onnx-zipformer-thai-2024-06-20
[ -s $A/tokens.txt ] || { curl -fsSL -o a.tar.bz2 https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$A.tar.bz2; tar xjf a.tar.bz2 && rm a.tar.bz2; }
echo "พร้อม: $M"
