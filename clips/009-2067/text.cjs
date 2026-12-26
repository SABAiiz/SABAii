// กล่องขาวของมีม → build/text.png
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '../..');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 262 } });
  await p.route('http://clip.test/**', r => { const f = path.join(R, new URL(r.request().url()).pathname); fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ contentType: 'text/html', body: '<meta charset=utf-8><link rel=stylesheet href=/src/styles/fonts.css><body style="margin:0;height:262px;background:#fff;color:#000;font:600 94px/1.2 Anuphan;display:grid;place-content:center;text-align:center">แอปจดการบ้าน<br>ในปี 2067' }); });
  await p.goto('http://clip.test/x'); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(__dirname, 'build/text.png') }); await b.close(); })();
