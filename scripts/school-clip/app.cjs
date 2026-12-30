// เปิดแอปจริงจาก repo + Supabase ปลอม (ห้องตัวอย่าง) · ใช้ร่วมกันทั้งจอมินนี่และจอเพื่อน
const path=require('path'),fs=require('fs');
const ROOT=path.join(__dirname,'../..');
const {SESSION}=require(ROOT+'/tests/fake-login.cjs');
const {chromium}=require('playwright');
const NOW=new Date('2027-01-12T07:20:00Z'); // อ. 12 ม.ค. 70 14:20 น.
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ymd=n=>{const d=new Date(NOW);d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'})};
const ago=m=>new Date(NOW-m*60e3).toISOString();
const ROOM='a1b2c3d4-0000-4000-8000-000000000001';
const face=(bg,hair,skin,shirt)=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const P=[['u-min','มินนี่',face('#DCEAFF','#2B1B12','#F2C9A5','#0A6CF1'),'head',0],['f2','ต้น',face('#E2F6EC','#1A1A1A','#D9A27A','#1F8A5B'),'member',1],['f1','มายด์',face('#FFE3D6','#1E1410','#EDB98F','#F08A5D'),'mod',2],['f3','น้ำ',face('#EEE8FF','#3A2418','#F5D0B0','#8B7CF6'),'member',9],['f4','ปั้น',face('#FFF4D6','#2A1A10','#E8B48C','#E0A21B'),'member',300]];
const TASKS=[{title:'Unit 5 Workbook หน้า 42–45',subject_name:'ภาษาอังกฤษ',due:1},{title:'สรุปบทที่ 3 ระบบนิเวศ',subject_name:'ชีววิทยา',due:6},{title:'สอบย่อยบทที่ 4',subject_name:'ฟิสิกส์',due:8,type:'exam'}];
const cards=[
 {id:'c1',title:'Unit 5 Workbook หน้า 42–45',subject:'อังกฤษ',due:ymd(1),by:'f1',at:ago(1500),done_by:['f3']},
 {id:'c2',title:'สอบย่อยบทที่ 4',subject:'ฟิสิกส์',due:ymd(8),by:'f1',at:ago(1700),done_by:[]}];
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
const calls=[];
function rpc(name,b,uid){
 const n=k=>P.find(p=>p[0]===k)[1];
 if(name==='room_mine')return[{id:ROOM,name:'ม.4/2',code:'K4M21X',members:P.length,head:uid==='u-min',kind:'class',fresh:0,theme:{},notify:'all'}];
 if(name==='room_card_add'){const id='00000000-0000-4000-8000-0000000000'+(10+cards.length);cards.unshift({id,title:b.p_title,subject:b.p_subject,due:b.p_due,by:uid,at:NOW.toISOString(),done_by:[]});return id}
 if(name==='room_view')return{room:{id:ROOM,name:'ม.4/2',code:'K4M21X',kind:'class',theme:{},my_notify:'all',my_snooze:null,head:'u-min',is_head:uid==='u-min',my_role:P.find(p=>p[0]===uid)[3],muted_until:null},
  members:P.map(([id,name,avatar,role,m])=>({id,name,avatar,username:null,me:id===uid,head:role==='head',role,muted:false,seen:ago(m)})),
  cards:cards.map(c=>({id:c.id,title:c.title,subject:c.subject,due_date:c.due,mine:c.by===uid,by_id:c.by,by:n(c.by),state:'live',source:null,yes:[],no:0,my_vote:null,kind:'task',owners:[],created_at:c.at,note:null,photo:null,tint:null,done:c.done_by.length,done_by:c.done_by,doing:[],going:[],cant:0,status:'todo'}))};
 if(name==='room_chat_unread')return{}; if(name==='room_chat_channels'||name==='room_chat_list')return[];
 if(name==='sync_push')return 0;
 return null;
}
const CSS=`#toast{display:none!important}
.demo-tap{position:fixed;z-index:2147483647;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(10,108,241,.28);border:2px solid rgba(10,108,241,.7);pointer-events:none}`;
async function open(uid,{dpr=3,tasks=TASKS}={}){
 const [,name,avatar]=P.find(p=>p[0]===uid);
 const S={...SESSION,user:{...SESSION.user,id:uid,name,avatar:''}};
 const browser=await chromium.launch({args:['--force-device-scale-factor=3']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:dpr,hasTouch:true,isMobile:true,locale:'th-TH',timezoneId:'Asia/Bangkok',serviceWorkers:'block'});
 await ctx.clock.install({time:NOW});await ctx.clock.resume();
 await ctx.addInitScript(([s,u])=>{try{localStorage.setItem('sabaii-auth',s);localStorage.setItem('sabaii-push-asked','1');localStorage.setItem('sabaii-tour-done','1');localStorage.setItem('sabaii-onboarded','1');localStorage.setItem('sabaii-terms:'+u,'2026-12-03')}catch{}},[JSON.stringify(S),uid]);
 await ctx.route('https://sabaii.test/**',r=>{let f=path.join(ROOT,decodeURIComponent(new URL(r.request().url()).pathname));if(f.endsWith('/'))f+='index.html';if(!f.startsWith(ROOT)||!fs.existsSync(f))return r.fulfill({status:404,body:''});r.fulfill({status:200,contentType:TYPES[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)})});
 await ctx.routeWebSocket(/\/realtime\/v1\/websocket/,ws=>ws.onMessage(raw=>{const m=JSON.parse(raw);if(m.event!=='phx_join')return;ws.send(JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok',response:{}}}));ws.send(JSON.stringify({topic:m.topic,event:'presence_state',payload:Object.fromEntries(['u-min','f1','f2'].map(k=>[k,{metas:[{phx_ref:'x'}]}]))}))}));
 await ctx.route('https://*.supabase.co/**',route=>{const q=route.request(),p=new URL(q.url()).pathname,cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  if(q.method()==='OPTIONS')return route.fulfill({status:200,headers:cors});
  const m=p.match(/rpc\/(\w+)$/);let b={};try{b=q.postDataJSON()||{}}catch{}
  if(m)calls.push([uid,m[1],b]);
  const out=m?rpc(m[1],b,uid):null;
  const body=out!==null?out:p.startsWith('/rest/v1/')?[]:{};
  return route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(body)})});
 const page=await ctx.newPage();page.on('pageerror',e=>console.error('pageerror',e.message));
 await page.goto('https://sabaii.test/#/home');await page.waitForFunction(()=>window.__sabaii?.state);await wait(900);
 await page.evaluate(()=>window.__sabaii.setPref('toured',true));
 if(await page.locator('#ob-skip').count()){await page.click('#ob-skip');await wait(500)}
 await page.evaluate(n=>window.__sabaii.setPref('display_name',n),name);
 await page.evaluate(async([ts,ds])=>{for(const[i,t]of ts.entries())await window.__sabaii.addTasks([{title:t.title,subject_name:t.subject_name,type:t.type||'homework',due_date:ds[i],source:'text',draft_key:'demo-'+i}])},[tasks,tasks.map(t=>ymd(t.due))]);
 if(await page.locator('#tour-skip').count())await page.click('#tour-skip');
 await page.addStyleTag({content:CSS});await wait(700);
 return{browser,ctx,page};
}
module.exports={open,wait,calls,cards,ROOM,ROOT,NOW};
