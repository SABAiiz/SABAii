const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'../..'),FPS=30,W=4;
const face=(bg,hair,skin,shirt)=>`<svg viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`;
const fonts=[...fs.readFileSync(ROOT+'/src/styles/fonts.css','utf8').matchAll(/@font-face\s*{[^}]*anuphan[^}]*}/gi)].map(m=>m[0].replace(/url\(["']?[^)"']*?(anuphan[^)"']+)["']?\)/g,'url(/assets/fonts/$1)')).join('\n');
const D={a:JSON.parse(fs.readFileSync('f/a/r.json')),b:JSON.parse(fs.readFileSync('f/b/r.json'))};
const html=fs.readFileSync(__dirname+'/clip.html','utf8').replace('/*FONTS*/',()=>fonts).replace('/*DATA*/null',()=>JSON.stringify(D)).replace('<!--F1-->',face('#DCEAFF','#2B1B12','#F2C9A5','#0A6CF1')).replace('<!--F2-->',face('#E2F6EC','#1A1A1A','#D9A27A','#1F8A5B'));
const still=process.argv[2]==='--still'?process.argv[3].split(',').map(Number):null;
(async()=>{
 const b=await chromium.launch();
 const mk=async()=>{const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.error(e.message));await p.route('https://clip.test/**',r=>{const u=decodeURIComponent(new URL(r.request().url()).pathname);if(u==='/')return r.fulfill({contentType:'text/html',body:html});const f=u.startsWith('/f/')?'.'+u:ROOT+u;fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:{'.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2'}[path.extname(f)]}):r.fulfill({status:404,body:''})});await p.goto('https://clip.test/');await p.evaluate(()=>seek(0));await p.evaluate(()=>document.fonts.ready);return p};
 if(still){const p=await mk();fs.rmSync('st',{recursive:true,force:true});fs.mkdirSync('st');for(const[i,t]of still.entries()){await p.evaluate(t=>seek(t),t);await p.screenshot({path:`st/${i}.jpg`,type:'jpeg',quality:85})}console.log('dur',await p.evaluate(()=>DUR));await b.close();return}
 fs.rmSync('o',{recursive:true,force:true});fs.mkdirSync('o');
 const ps=await Promise.all(Array.from({length:W},mk)),n=Math.round(await ps[0].evaluate(()=>DUR)*FPS);
 await Promise.all(ps.map(async(p,k)=>{for(let i=Math.floor(n*k/W);i<Math.floor(n*(k+1)/W);i++){await p.evaluate(t=>seek(t),i/FPS);await p.screenshot({path:`o/${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:95})}}));
 await b.close();
 require('child_process').execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','30','-i','o/%05d.jpg','-c:v','libx264','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',ROOT+'/docs/promo/school-demo.mp4']);console.log(n,'frames → docs/promo/school-demo.mp4');
})().catch(e=>{console.error(e);process.exit(1)});
