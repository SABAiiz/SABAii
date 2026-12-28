import fs from 'fs'; const r = new URL('./build/v/', import.meta.url).pathname;
fs.writeFileSync(new URL('./build/frames.json', import.meta.url), JSON.stringify(Object.fromEntries(fs.readdirSync(r).map(d => [d, fs.readdirSync(r + d).filter(f => f.endsWith('.jpg')).length]))));
