"""สร้างเสียงพากย์ทุกท่อนจาก say.mjs ด้วย ElevenLabs → build/voice-raw/<ท่อน>.mp3 (มีไฟล์แล้วข้าม ไม่เสียเครดิตซ้ำ)
python3 tts.py [010,011] [--go]   ไม่ใส่ --go = นับเครดิตอย่างเดียว
คีย์อยู่ในความลับของสภาพแวดล้อม (api.elevenlabs.io · xi-api-key) ระบบใส่ให้เอง ไม่ต้องเขียนลงไฟล์ · ต้องเป็นแพ็กเสียเงินขึ้นไปถึงใช้โปรโมทได้"""
import subprocess as sp, json, os, sys, urllib.request as rq
from concurrent.futures import ThreadPoolExecutor
os.chdir(os.path.dirname(os.path.abspath(__file__))); R = 'build/voice-raw'; os.makedirs(R, exist_ok=True)
VOICE = {'keng': 'CX4GZyM0eZ1jqiA0aVDD', 'bas': 'nfciuQZRcRZPE4LdmCw4'}  # Mhee Pooh · Tinnapob (เสียงที่เจ้าของเลือกไว้)
L = [l.split('\t') for l in sp.run(['node', 'say.mjs'], capture_output=True, text=True, check=True).stdout.splitlines()]
ids = next((a.split(',') for a in sys.argv[1:] if a[0] != '-'), None)
todo = [x for x in L if (not ids or x[0].split('.')[0] in ids or x[0] == 'end') and not any(os.path.exists(f'{R}/{x[0]}{e}') for e in ('.mp3', '.wav'))]
print(len(todo), 'ท่อน ราว', sum(len(t) for _, _, t in todo), 'เครดิต')
def one(x):
    k, w, t = x; q = rq.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{VOICE[w]}?output_format=mp3_44100_128', json.dumps({'text': t, 'model_id': 'eleven_v4'}).encode(), {'Content-Type': 'application/json', 'xi-api-key': 'proxy'})
    try: b = rq.urlopen(q, timeout=90).read(); open(f'{R}/{k}.mp3', 'wb').write(b)
    except Exception as e: return f'{k}: {e}'
if '--go' in sys.argv:
    with ThreadPoolExecutor(2) as ex: bad = [r for r in ex.map(one, todo) if r]
    print('พลาด', len(bad), bad[:5])
