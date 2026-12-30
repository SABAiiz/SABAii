// ตัวละครสมุด SABAii (0.99.106 · เจ้าของเลือก: แบน 2D หน้าอยู่บนป้ายชื่อ ไม่เอา 3D) = สมุดสีน้ำเงินกับที่คั่นจากโลโก้ · 6 อารมณ์
//   NODE_PATH=$(npm root -g) node scripts/mascot.cjs
//   → assets/mascot/<อารมณ์>.svg (ตัวอย่างในแอป) + android/widget/res/drawable-nodpi/mascot_<อารมณ์>.webp (วิดเจ็ต)
//   พิกัดเดียวกับการ์ด 368×172 ชิดขวาล่าง · ภาพตัดมาแค่ x 168–368, y -60–172 (เผื่อที่คั่นตอนการ์ดสูงกว่าเดิม)
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const K={b:'#2E6BFF',d:'#1C4FD8',n:'#123A9E',p:'#FFF3D9',i:'#14204F',y:'#FFC83A',yd:'#EFA91E',w:'#FFFBF2',c:'#FF9FA6'};
const line=(d,w,c,x='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const limb=(d,w=12)=>line(d,w,K.d);
const cover=(x,y,w,h,l,r,f)=>`<path d="M${x+l} ${y}H${x+w-r}Q${x+w} ${y} ${x+w} ${y+r}V${y+h-r}Q${x+w} ${y+h} ${x+w-r} ${y+h}H${x+l}Q${x} ${y+h} ${x} ${y+h-l}V${y+l}Q${x} ${y} ${x+l} ${y}Z" fill="${f}"/>`;
const RIB={flop:`<path d="M12-46V-68Q12-79 24-79H45L39-71.500 45-64H31Q28-64 28-60V-46Z" fill="${K.y}"/><path d="M12-52V-68Q12-79 24-79 17-76 17-67V-52Z" fill="${K.yd}"/>`,
 up:`<path d="M12-46Q18-60 11-72 7-82 14-92L21-86 30-90Q24-80 28-71 33-58 28-46Z" fill="${K.y}"/>`,
 droop:`<path d="M12-46V-56Q12-64 20-64T28-56V-31L20-37 12-31Z" fill="${K.y}"/>`};
function face(m) {
 const ink=K.i,y=-8,L=-10,R=20,cx=5;let s=`<rect x="-31" y="-34" width="72" height="54" rx="19" fill="${K.w}"/>`;
 const dot=(x,dx=0,dy=0,rx=5,ry=6.4)=>`<ellipse cx="${x+dx}" cy="${y+dy}" rx="${rx}" ry="${ry}" fill="${ink}"/><circle cx="${x+dx+1.6}" cy="${y+dy-2.4}" r="1.7" fill="#fff"/>`;
 const ch=(q=0)=>`<ellipse cx="${L-10+q}" cy="4" rx="6" ry="4" fill="${K.c}"/><ellipse cx="${R+10+q}" cy="4" rx="6" ry="4" fill="${K.c}"/>`;
 if(m==='later')s+=[L,R].map(x=>`<path d="M${x-7}-9H${x+7}A7 7.500 0 0 1 ${x-7}-9Z" fill="${ink}"/>`).join('')+ch()+line(`M${cx-6} 4Q${cx} 10 ${cx+6} 4`,3.2,ink);
 if(m==='tomorrow')s+=dot(L,-5)+dot(R,-5)+ch(-3)+line(`M${cx-8} 7H${cx}`,3.2,ink);
 if(m==='today')s+=line(`M${L-6}-14L${L+3}-8 ${L-6}-2M${R+6}-14L${R-3}-8 ${R+6}-2`,3.6,ink)+ch()+`<path d="M${cx-8} 13Q${cx-8} 1 ${cx} 1T${cx+8} 13Q${cx} 17 ${cx-8} 13Z" fill="${ink}"/><path d="M${cx-4.500} 13.500Q${cx} 8 ${cx+4.500} 13.500 ${cx} 15.500 ${cx-4.500} 13.500Z" fill="#FF7F88"/>`;
 if(m==='overdue')s+=dot(L,-1,1)+dot(R,-1,1)+line(`M${L-7}-17L${L+4}-21M${R+7}-17L${R-4}-21`,3,ink)+ch()+line(`M${cx-6} 10Q${cx} 4 ${cx+6} 10`,3.2,ink)+`<path d="M${R+6} 1Q${R+12} 9 ${R+6} 12.500 ${R} 9 ${R+6} 1Z" fill="#7CC4FF"/>`;
 if(m==='done')s+=`<path d="M${L-11}-15H${L+10}Q${L+11} 1 ${L} 1T${L-11}-15ZM${R-10}-15H${R+11}Q${R+11} 1 ${R} 1T${R-10}-15Z" fill="${ink}"/>`+line(`M${L-10}-14H${R+10}`,3.4,ink)+line(`M${L-5}-10L${L-1}-10M${R-5}-10L${R-1}-10`,2.4,'#7F93D6')+ch()+line(`M${cx-8} 6Q${cx} 15 ${cx+8} 6`,3.2,ink);
 if(m==='quiet')s+=dot(L,-3,-3,5.6,7)+dot(R,-3,-3,5.6,7)+ch()+line(`M${cx-4} 7Q${cx} 4 ${cx+4} 7`,3,ink);
 return s}
const cup=`<g transform="translate(-62 14) rotate(-8)"><path d="M2-34L6-8" stroke="#FF7F6B" stroke-width="4" stroke-linecap="round"/><path d="M-13-10H15L11 20Q10.500 24 6.500 24H-4.500Q-8.500 24-9 20Z" fill="#F3C79B"/><path d="M-13-10H15L14.200-3H-12.200Z" fill="#FFF3E2"/><rect x="-16" y="-15" width="34" height="7" rx="3.500" fill="#fff"/><g fill="#5A3427"><circle cx="-3" cy="18" r="2.700"/><circle cx="4" cy="19" r="2.700"/><circle cx="1" cy="12.500" r="2.700"/><circle cx="8" cy="13" r="2.700"/><circle cx="-6" cy="12" r="2.700"/></g></g>`;
function book(m) {
 const legs={later:limb('M-16 48V64M18 48V64',13),done:limb('M-14 48Q-16 62-26 66M16 48Q20 60 34 60',13),today:limb('M-16 48L-22 64M18 48L24 64',13),overdue:limb('M-18 48Q-22 60-34 60M20 48Q24 60 36 60',13)}[m]||'';
 const back={done:limb('M-44-6Q-72-22-48-46 -40-52-30-50')+limb('M46-6Q76-22 54-46 46-52 36-50'),overdue:limb('M-44 14Q-56 26-54 42')+limb('M48 14Q60 26 58 42'),later:limb('M48 10Q66 18 54 34 50 38 46 36')}[m]||'';
 const front={later:cup+limb('M-42 20Q-50 30-60 24'),today:limb('M-45 32Q-54 20-33 14',13)+limb('M51 32Q62 20 43 14',13)}[m]||'';
 return legs+back+cover(-40,-57,96,106,9,20,K.n)+cover(-40,-53,91,103,9,18,K.p)+line('M49.500-30V32',1.6,'#E8D3A4')+(m==='overdue'?'':RIB[m==='today'?'up':'flop'])+cover(-48,-50,94,104,10,21,K.b)+`<path d="M-38-50H-35V54H-38Q-48 54-48 44V-40Q-48-50-38-50Z" fill="${K.d}"/>`+(m==='overdue'?RIB.droop.replace('<path','<path transform="translate(0 -3)"'):'')+face(m)+front}
const drops=`<g fill="#BFE4FF"><path d="M0-8Q7 2 0 6 -7 2 0-8Z" transform="translate(-58-52) rotate(-35)"/><path d="M0-8Q7 2 0 6 -7 2 0-8Z" transform="translate(68-40) rotate(35)"/><path d="M0-6Q5 1.500 0 4.500 -5 1.500 0-6Z" transform="translate(76-14) rotate(60)"/></g>`;
const cloud=`<g transform="translate(262 29)"><path d="M-34 14A13 13 0 0 1-30-11 19 19 0 0 1 5-17 15 15 0 0 1 31-6 11 11 0 0 1 32 14Z" fill="#8F9BD9"/><g stroke="#7CC4FF" stroke-width="3.400" stroke-linecap="round"><path d="M-44 28L-47 37M40 26L37 35M52 50L49 59M-54 56L-57 65"/></g></g>`;
const POS={later:'translate(268 92) rotate(5) scale(1.02)',tomorrow:'translate(288 122) rotate(-9) scale(1.62)',today:'translate(276 100) rotate(-4) scale(1.02)',overdue:'translate(266 112) rotate(-5) scale(.96)',done:'translate(262 98) rotate(9) scale(1.02)',quiet:'translate(286 142) scale(1.12)'};
const shadow={later:[270,160,56,'#C4B7F2'],today:[276,166,54,'#D9463A'],overdue:[268,170,60,'#1D2560'],done:[262,166,58,'#93D8B4']};
const inner = m => { const q = shadow[m]; return `${q ? `<ellipse cx="${q[0]}" cy="${q[1]}" rx="${q[2]}" ry="7" fill="${q[3]}"/>` : ''}<g transform="${POS[m]}">${book(m)}${m === 'today' ? drops : ''}</g>${m === 'overdue' ? cloud : ''}${m === 'quiet' ? `<g fill="${K.d}"><rect x="240" y="154" width="28" height="26" rx="12"/><rect x="312" y="154" width="28" height="26" rx="12"/></g>` : ''}`; };
const svg = m => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="232" viewBox="168 -60 200 232">${inner(m)}</svg>`;
(async () => {
  const { chromium } = require('playwright'), b = await chromium.launch(), p = await b.newPage();
  fs.mkdirSync(R + '/assets/mascot', { recursive: true });
  for (const m of Object.keys(POS)) {
    const s = svg(m); fs.writeFileSync(`${R}/assets/mascot/${m}.svg`, s);
    const url = await p.evaluate(async s => { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(s); await i.decode(); const c = document.createElement('canvas'); c.width = 800; c.height = 928; c.getContext('2d').drawImage(i, 0, 0, 800, 928); return c.toDataURL('image/webp', .95); }, s);
    fs.writeFileSync(`${R}/android/widget/res/drawable-nodpi/mascot_${m}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
})();
