// คลิปสาธิตสำหรับส่งให้โรงเรียน (32 วิ ไม่มีเสียง) → docs/promo/school-demo.mp4 · แอปจริง + Supabase ปลอม ชื่อและงานเป็นตัวอย่าง ไม่แตะข้อมูลผู้ใช้
//   รันในโฟลเดอร์ชั่วคราวนอก repo (เฟรมเก็บในโฟลเดอร์ที่ยืนอยู่): node <repo>/scripts/school-clip/rec.cjs && node <repo>/scripts/school-clip/render.cjs
//   ดูภาพนิ่งก่อน: render.cjs --still 0,5,20
const fs=require('fs');const {open,wait,cards,calls}=require('./app.cjs');
async function rec(page,name){
 const dir='f/'+name;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
 const cdp=await page.context().newCDPSession(page);const fr=[],marks={};let t0;
 cdp.on('Page.screencastFrame',e=>{cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{});const t=e.metadata.timestamp;const f=String(fr.length).padStart(4,'0')+'.jpg';fs.writeFileSync(dir+'/'+f,Buffer.from(e.data,'base64'));fr.push([t,f])});
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:93,maxWidth:1170,maxHeight:2532,everyNthFrame:1});
 await wait(300);
 return{mark:k=>marks[k]=Date.now()/1e3,stop:async()=>{await cdp.send('Page.stopScreencast');t0=fr[0][0];const o={frames:fr.map(([t,f])=>[+(t-t0).toFixed(3),f]),marks:Object.fromEntries(Object.entries(marks).map(([k,v])=>[k,+(v-t0).toFixed(3)]))};fs.writeFileSync(dir+'/r.json',JSON.stringify(o));console.log(name,fr.length,'frames',o.frames.at(-1)[0]+'s',JSON.stringify(o.marks))}};
}
const tap=async(page,loc)=>{const b=await loc.boundingBox();const x=b.x+b.width/2,y=b.y+b.height/2;
 await page.evaluate(([x,y])=>{const d=document.createElement('div');d.className='demo-tap';d.style.left=x+'px';d.style.top=y+'px';document.documentElement.append(d);d.animate([{transform:'scale(1.35)',opacity:0},{transform:'scale(1)',opacity:1,offset:.35},{transform:'scale(.82)',opacity:1,offset:.6},{transform:'scale(1.15)',opacity:0}],{duration:620,easing:'ease-out'}).onfinish=()=>d.remove()},[x,y]);
 await wait(330);await loc.tap()};
(async()=>{
 fs.mkdirSync('f',{recursive:true});
 const a=await open('u-min',{}),p=a.page;
 let r=await rec(p,'a');await wait(2300);
 r.mark('tapType');await tap(p,p.locator('.tile',{hasText:'พิมพ์'}));await wait(1000);
 r.mark('type');
 for(const g of new Intl.Segmenter('th',{granularity:'grapheme'}).segment('คณิต แบบฝึกหัด 4.3 ส่งวันศุกร์')){await p.keyboard.type(g.segment);await wait(75)}
 r.mark('typed');await wait(3300);
 r.mark('tapRoom');await tap(p,p.locator('.modal button, dialog button, button',{hasText:/^\s*ม\.4\/2\s*$/}).last());await wait(1500);
 r.mark('tapSave');await tap(p,p.locator('#add-save'));await wait(4300);r.mark('end');await r.stop();
 await p.screenshot({path:'a-end.png'});
 console.log(cards.map(c=>c.title+'|'+c.subject+'|'+c.due+'|'+c.by));
 await a.browser.close();
 const b=await open('f2',{tasks:[{title:'สรุปบทที่ 3 ระบบนิเวศ',subject_name:'ชีววิทยา',due:6},{title:'สอบย่อยบทที่ 4',subject_name:'ฟิสิกส์',due:8,type:'exam'}]}),q=b.page;
 r=await rec(q,'b');await wait(1500);
 r.mark('tapNav');await tap(q,q.locator('#nav a[data-r="room"]'));await wait(4200);
 r.mark('tapMine');await tap(q,q.locator('.rm2-post',{hasText:'แบบฝึกหัด 4.3'}).locator('button',{hasText:'งานฉัน'}));await wait(2000);
 r.mark('tapHome');await tap(q,q.locator('#nav a[data-r="home"]'));await wait(3600);r.mark('end');await r.stop();
 await b.browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
