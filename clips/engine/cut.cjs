// ลบพื้นหลังรูป: node clips/engine/cut.cjs รูป.jpg ออก.png   (แล้วทำขอบขาวต่อด้วย sticker.py)
// ครั้งแรก: npm i --prefix ~/.sabaii-cut @imgly/background-removal-node
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const M = require('os').homedir() + '/.sabaii-cut/node_modules/@imgly/background-removal-node', { removeBackground } = require(M);
const [a, b] = process.argv.slice(2);
removeBackground(pathToFileURL(path.resolve(a)).href, { publicPath: `file://${M}/dist/` }).then(async r => { fs.writeFileSync(b, Buffer.from(await r.arrayBuffer())); console.log(b); }).catch(e => { console.error(e); process.exit(1); });
