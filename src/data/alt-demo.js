// ALT only. Local actors and data, no tokens, Supabase client, network or OS notifications.
const ME = 'alt-me', now = () => new Date().toISOString(), id = () => crypto.randomUUID();
const when = minutes => new Date(Date.now() + minutes * 60000).toISOString();
const day = n => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
};
const need = (value, message = 'ไม่พบข้อมูลทดลองนี้') => {
  if (!value) throw Error(message);
  return value;
};
const change = (list, key, on) => [...list.filter(v => v !== key), ...(on ? [key] : [])];
const channel = (name, card = null) => ({ id: id(), name, card, messages: [], post_role: 'all', unread: 0, mention: 0 });
const message = (by, body, at = now()) => ({ id: id(), by, body, at, reactions: [], mentions: [] });
function room(name, kind, code, head = ME) {
  return { id: id(), name, kind, code, joined_at: now(), fresh: 0, theme: {p:'base'},
    roles: { [ME]:'member', mint:'member', ton:'member', fah:'scribe', [head]:'head' },
    muted: {}, cards: [], channels: [channel('คุยกัน'), channel('ถามการบ้าน')] };
}
function card(p, author = ME) {
  return { id:id(), title:p.p_title, subject:p.p_subject, due_date:p.p_due, created_at:now(), kind:p.p_kind || 'task',
    at_time:p.p_time, place:p.p_place, source:p.p_source, photo:p.p_photo, tint:p.p_tint,
    by_id:author, mine:author === ME, owners:p.p_owners || [], status:'todo', state:'live',
    yes:[], no:0, doing:[], done_by:[], done:0, going:[], cant:0 };
}
export function fixtures() {
  const people = [
    {id:ME,name:'นักเรียน ALT',username:'my_alt',relation:'self',bio:'บัญชีทดลองในเครื่อง'},
    {id:'mint',name:'มิ้นท์',username:'mint_notes',relation:'friend',bio:'ชอบจดสรุปชีวะ'},
    {id:'ton',name:'ต้น',username:'ton_math',relation:'incoming',bio:'อ่านคณิตด้วยกันไหม'},
    {id:'fah',name:'ฟ้า',username:'fah_art',relation:'none',bio:'วาดรูปกับทำสไลด์'},
    {id:'mew',name:'มิว',username:'mew_science',relation:'none',bio:'ชมรมวิทย์'}
  ];
  const a = room('ม.4/16','class','M416QA'), b = room('ทีมโปรเจกต์','group','TEAM04'), c = room('ชมรมวิทย์','club','ALT416','mint');
  delete c.roles[ME]; c.roles.mew = 'mod';
  a.cards = [
    Object.assign(card({p_title:'สรุปการรักษาดุลยภาพของน้ำ',p_subject:'ชีววิทยา',p_due:day(1),p_source:'board'},'mint'),{done_by:['mint'],done:1,doing:['ton']}),
    Object.assign(card({p_title:'แบบฝึกหัดฟังก์ชัน หน้า 42',p_subject:'คณิตศาสตร์',p_due:day(3),p_source:'teacher'},'ton'),{state:'pending',yes:['fah']}),
    card({p_title:'นัดซ้อมพรีเซนต์',p_kind:'event',p_due:day(2),p_time:'15:30',p_place:'ห้องสมุด'},'fah')
  ];
  b.cards.push(card({p_title:'ออกแบบสไลด์และแบ่งบทพูด',p_due:day(2),p_owners:['fah',ME]},'fah'));
  c.cards.push(card({p_title:'กิจกรรมชมรม',p_due:day(4),p_kind:'event',p_time:'14:30',p_place:'ห้องวิทย์'},'mint'));
  a.channels[0].messages.push(message('ton','ใครมีสรุปชีวะบ้างครับ',when(-12)),message('mint','เราแชร์ไว้ในโปรไฟล์แล้วนะ',when(-7)));
  a.channels[0].unread = 2;
  b.channels[0].messages.push(message('fah','เราทำปกให้แล้ว ช่วยตรวจสไลด์หน่อยนะ',when(-8)));
  const notes = [{id:id(),ownerId:'mint',kind:'text',title:'การรักษาดุลยภาพของน้ำ',subject:'ชีววิทยา',body:'เมื่อดื่มน้ำมาก การหลั่ง ADH ลดลง ท่อรวมดูดน้ำกลับน้อยลง ปัสสาวะจึงมากขึ้นและเจือจางลง',saved:false}];
  return { people, rooms:[a,b,c], notes, profile:{}, blocked:[], reports:[] };
}

// Serialize read/modify/write in one IndexedDB transaction, including across tabs.
// Media are separate records so loading a room never copies all photo blobs.
async function openStorage() {
  const db = await new Promise((resolve,reject) => {
    const req = indexedDB.open('sabaii-alt-social',1);
    req.onupgradeneeded = () => req.result.createObjectStore('demo');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db.onversionchange = () => db.close();
  return (key, fn, write = true) => new Promise((resolve,reject) => {
    const tx = db.transaction('demo',write ? 'readwrite' : 'readonly');
    const table = tx.objectStore('demo'), req = table.get(key);
    let out;
    tx.oncomplete = () => resolve(out);
    tx.onabort = () => reject(tx.error || Error('บันทึกข้อมูลทดลองไม่สำเร็จ'));
    req.onsuccess = () => {
      try {
        const entry = req.result || {};
        out = fn(entry);
        if (write) table.put(entry,key);
      } catch (e) { reject(e); tx.abort(); }
    };
  });
}
const find = (list, key) => list.find(v => v.id === key);
const joined = s => s.rooms.filter(r => r.roles[ME]);
const summary = r => {
  const {roles,channels,cards,muted,...info} = r;
  return {...info, members:Object.keys(roles).length, my_role:roles[ME],head:roles[ME] === 'head',is_head:roles[ME] === 'head'};
};
const newCode = s => {
  let code;
  do { code = id().slice(0,6).toUpperCase(); } while (s.rooms.some(r => r.code === code));
  return code;
};
function view(s,r) {
  const members = Object.entries(r.roles).map(([uid,role]) => ({...find(s.people,uid),me:uid===ME,
    role,head:role==='head',muted:Date.parse(r.muted[uid]) > Date.now(),seen:when(uid==='fah'?-45:-1)}));
  return { room:summary(r), members, cards:r.cards.map(c => ({...c,by:find(s.people,c.by_id)?.name})) };
}
export function run(s, op, p = {}) {
  const rooms = joined(s), person = find(s.people,p.p_user), self = find(s.people,ME);
  const hasSpace = () => need(rooms.length < 10,'อยู่ได้สูงสุด 10 ห้อง');
  switch(op) {
    case 'room_mine': return rooms.map(summary);
    case 'room_create': {
      hasSpace();
      const r = room(p.p_name,p.p_kind,newCode(s));
      s.rooms.push(r); return summary(r);
    }
    case 'room_join': {
      const r = need(s.rooms.find(x=>x.code === p.p_code.toUpperCase()),'ไม่พบรหัสในเครื่องนี้ ลอง ALT416');
      if (!r.roles[ME]) { hasSpace(); r.roles[ME]='member'; r.joined_at=now(); }
      return summary(r);
    }
    case 'room_chat_unread': return Object.fromEntries(rooms.map(r=>[r.id,{n:r.channels.reduce((n,c)=>n+c.unread,0)}]));
    case 'profile_card': {
      const u = need(p.p_username ? s.people.find(x=>x.username===p.p_username.replace(/^@/,'').toLowerCase()) : p.p_user ? person : self);
      const mine = u.id===ME, blocked=s.blocked.includes(u.id);
      const can_view=!blocked && (mine || u.relation==='friend' || rooms.some(r=>r.roles[u.id]));
      const notes = s.notes.filter(n=>n.ownerId===u.id);
      return {...u,blocked,can_view,notes:can_view?notes:[],shared:notes.length,
        friends:mine?s.people.filter(x=>x.relation==='friend').length:2,incoming:s.people.filter(x=>x.relation==='incoming').length};
    }
    case 'profile_set': {
      const username=p.p_username.trim().replace(/^@/,'').toLowerCase();
      need(/^[a-z0-9_]{3,24}$/.test(username),'ใช้ a–z ตัวเลข หรือ _ จำนวน 3–24 ตัว');
      need(!s.people.some(u=>u.id!==ME && u.username===username),'ชื่อนี้มีคนใช้แล้ว');
      Object.assign(self,{username,bio:p.p_bio}); return true;
    }
    case 'friends_mine': {
      const of = rel => s.people.filter(x=>x.relation===rel && !s.blocked.includes(x.id));
      return {friends:of('friend'),incoming:of('incoming'),sent:of('sent')};
    }
    case 'user_find': return s.people.filter(x=>!s.blocked.includes(x.id) && (x.name+' '+x.username).toLowerCase().includes(p.p_q.toLowerCase().replace(/^@/,'')));
    case 'friend_request': return need(person).relation = person.relation==='incoming'?'friend':'sent';
    case 'friend_remove': case 'friend_respond': need(person).relation=p.p_accept?'friend':'none';return true;
    case 'note_share':
      if (!s.notes.some(n=>n.attachment_id===p.p_attachment)) s.notes.unshift({id:id(),ownerId:ME,attachment_id:p.p_attachment,kind:p.p_kind,body:p.p_body,subject:p.p_subject,title:p.p_title});
      return true;
    case 'note_unshare': s.notes=s.notes.filter(n=>n.attachment_id!==p.p_attachment);return true;
    case 'note_save': need(find(s.notes,p.p_note)).saved=p.p_on;return true;
    case 'notes_saved':return s.notes.filter(n=>n.saved && !s.blocked.includes(n.ownerId)).map(n=>({...n,owner:find(s.people,n.ownerId)}));
    case 'blocks_mine':return s.people.filter(x=>s.blocked.includes(x.id));
    case 'user_block':s.blocked=change(s.blocked,p.p_user,p.p_on);if(p.p_on)need(person).relation='none';return true;
    case 'report_content':s.reports.push({kind:p.p_kind,id:p.p_id,reason:p.p_reason,at:now()});return {hidden:false};
  }
  const key=p.p_msg || p.p_q;
  const matches = ch => ch.id===p.p_channel || (key && find(ch.messages,key));
  const r=need(rooms.find(x=>x.id===p.p_room || find(x.cards,p.p_card) || x.channels.some(matches)),'ไม่พบห้องทดลอง');
  const c=find(r.cards,p.p_card), ch=r.channels.find(matches), msg=ch && find(ch.messages,key);
  const channelFor = () => need(ch);
  switch(op) {
    case 'room_view':return view(s,r);
    case 'room_seen':r.fresh=0;break;
    case 'room_set_theme':return r.theme={p:p.p_preset,photo:p.p_photo,logo:p.p_logo,emoji:p.p_emoji};
    case 'room_snooze':r.my_snooze=p.p_minutes?when(p.p_minutes):null;return r.my_snooze || true;
    case 'room_notify_set':r.my_notify=p.p_level;break;
    case 'room_chat_notify_set':r.my_chat_notify=p.p_level;break;
    case 'room_set_kind':r.kind=p.p_kind;break;
    case 'room_rename':r.name=p.p_name;break;
    case 'room_code_reset':return r.code=newCode(s);
    case 'room_set_role':r.roles[need(person).id]=p.p_role;break;
    case 'room_mute':r.muted[p.p_user]=p.p_days?when(1440*p.p_days):null;break;
    case 'room_head_transfer':r.roles[ME]='member';r.roles[need(person).id]='head';break;
    case 'room_kick':delete r.roles[p.p_user];break;
    case 'room_leave':
      if(r.roles[ME]==='head') {const next=Object.keys(r.roles).find(k=>k!==ME);if(next)r.roles[next]='head';}
      delete r.roles[ME];break;
    case 'room_card_add': {
      const item=card(p);
      if (r.kind!=='group' && r.roles[ME]==='member') item.state='pending';
      r.cards.unshift(item);return item.id;
    }
    case 'room_card_reach':return {now:0,quiet:0,off:[]};
    case 'room_card_delete':r.cards=r.cards.filter(x=>x!==c);r.channels=r.channels.filter(x=>x.card!==c.id);break;
    case 'room_card_edit':Object.assign(c,{title:p.p_title,subject:p.p_subject,due_date:p.p_due,at_time:p.p_time,place:p.p_place,edited_at:now()});break;
    case 'room_card_own':c.owners=change(c.owners,ME,p.p_on);break;
    case 'room_card_vote':
      c.yes=change(c.yes,ME,p.p_vote==='yes');c.no=Number(p.p_vote==='no');c.my_vote=p.p_vote;
      return c.state=c.yes.length>=2?'live':c.no && ['head','mod'].includes(r.roles[ME])?'hidden':'pending';
    case 'room_card_set':
      c.status=p.p_status || 'todo';c.doing=change(c.doing,ME,c.status==='doing');
      c.done_by=change(c.done_by,ME,c.status==='done');c.done=c.done_by.length;
      c.going=change(c.going,ME,c.status==='going');c.cant=Number(c.status==='cant');break;
    case 'room_chat_channels':return r.channels.map(({messages,...info})=>{
      const visible=messages.filter(x=>!x.deleted && !s.blocked.includes(x.by));
      const ask=visible.findLast(x=>x.q && !x.best);
      return {...info,last:visible.at(-1),ask:ask && {...ask,answers:visible.filter(x=>x.reply?.id===ask.id).length}};
    });
    case 'room_chat_read':ch.unread=ch.mention=0;break;
    case 'room_chat_reads':return Object.keys(r.roles).filter(k=>k!==ME && k!=='fah').map(user=>({user,at:ch.messages.at(-1)?.at || now()}));
    case 'room_chat_list':return channelFor().messages.filter(x=>!s.blocked.includes(x.by) && (!p.p_before || x.at<p.p_before)).slice(-(p.p_limit || 50));
    case 'room_chat_card': {
      let topic=r.channels.find(x=>x.card===c.id);
      if (!topic) r.channels.push(topic=channel(c.title,c.id));
      return topic.id;
    }
    case 'room_chat_send': {
      const m=message(ME,p.p_body), reply=find(ch.messages,p.p_reply);
      Object.assign(m,{q:p.p_q,mentions:p.p_mentions||[],photo:p.p_photo,reply:reply && {id:reply.id,by:reply.by,body:reply.body,photo:!!reply.photo}});
      ch.messages.push(m);return m;
    }
    case 'room_chat_edit':msg.body=p.p_body;msg.edited=true;break;
    case 'room_chat_delete':
      Object.assign(msg,{deleted:true,body:null,photo:null,reactions:[]});
      for(const m of ch.messages) if(m.reply?.id===msg.id) m.reply={id:msg.id,by:msg.by};
      break;
    case 'room_chat_best':msg.best=p.p_answer;break;
    case 'room_chat_react':
      msg.reactions=msg.reactions.filter(x=>x.e!==p.p_emoji);
      if(p.p_on)msg.reactions.push({e:p.p_emoji,n:1,me:true});break;
    case 'room_channel_add': {
      const topic=channel(p.p_name);r.channels.push(topic);return topic.id;
    }
    case 'room_channel_edit':ch.name=p.p_name;if(p.p_locked!=null)ch.locked=p.p_locked;break;
    case 'room_channel_post_role':ch.post_role=p.p_role;break;
    case 'room_channel_delete':r.channels=r.channels.filter(x=>x!==ch);break;
    default:throw Error('ยังไม่มีการจำลอง '+op);
  }
  return true;
}

function respond(s,channelId,msgId) {
  const r=joined(s).find(x=>find(x.channels,channelId));
  if (!r) return;
  const ch=find(r.channels,channelId), m=find(ch.messages,msgId);
  if (!m || m.deleted) return;
  const actor=[...m.mentions,'mint','ton','fah'].find(k=>k!==ME && r.roles[k] && !s.blocked.includes(k) && !(Date.parse(r.muted[k])>Date.now()));
  if (!actor) return;
  const item=find(r.cards,ch.card) || r.cards.find(x=>x.state==='live' && x.status!=='done' && x.kind!=='event');
  const text=m.body || '';
  const body=/ส่ง|การบ้าน|งาน|วันไหน|เมื่อไหร่/.test(text)
    ? item ? item.title+(item.due_date?' ส่งวันที่ '+item.due_date:' ยังไม่ได้ระบุวันส่ง') : 'ยังไม่มีงานค้างในห้องนี้ ลองเพิ่มการ์ดได้เลย'
    : m.photo?'ได้รับรูปแล้ว ขอบคุณนะ':/สวัสดี|หวัดดี|hello|^hi/i.test(text)?'สวัสดี! ลองพิมพ์ถามว่า “มีงานอะไรบ้าง” ดูได้เลย'
    : /อ่าน|ติว/.test(text)?'ลองเข้าห้องอ่านด้วยกันตรงปุ่มนาฬิกาเลย'
    : m.q?'ลองแนบการ์ดงานให้หน่อยนะ จะได้ช่วยกันดู':'รับทราบแล้ว ขอบคุณนะ 🙌';
  const answer=message(actor,body);
  answer.reply={by:ME,id:m.id,body:m.body,photo:!!m.photo};
  ch.messages.push(answer);ch.unread++;
  return actor;
}
export async function createDemo() {
  let access,temporary=false;
  try { access=await openStorage(); }
  catch {
    temporary=true;
    const memory=new Map();
    access=async (k,fn,write=true)=>{
      const item=structuredClone(memory.get(k)||{}), out=fn(item);
      if(write)memory.set(k,item);
      return out;
    };
  }
  const update=(fn,write=true)=>access('world',item=>structuredClone(fn(item.state ||= fixtures())),write);
  const self=await update(s=>s.people[0]);
  const roster = new Map();
  let active=null, cast=()=>{}, cardsChanged=()=>{}, members=[],blocked=[];
  const readOnly=new Set(['room_mine','room_view','room_card_reach','room_chat_list','room_chat_channels','room_chat_reads','room_chat_unread','profile_card','friends_mine','notes_saved','blocks_mine','user_find']);
  async function rpc(op,p={}) {
    const result=await update(s=>run(s,op,p),!readOnly.has(op));
    if(op==='room_view'){
      roster.set(p.p_room,result.members);
      if(p.p_room===active)members=result.members;
    }
    if(op==='blocks_mine')blocked=result.map(x=>x.id);
    if(op==='user_block')blocked=change(blocked,p.p_user,p.p_on);
    if(op==='room_chat_send'){
      const rid=active, ch=p.p_channel;
      const buddy=members.find(x=>!x.me && !x.muted && !blocked.includes(x.id));
      if(buddy) setTimeout(()=>{if(active===rid)cast('typing',{ch,id:buddy.id});},380);
      setTimeout(async()=>{
        const sent=await update(s=>respond(s,ch,result.id)).catch(()=>null);
        if(sent && active===rid)cast('chat',{ch});
      },1450);
    }
    if(op==='room_card_add'){
      const rid=p.p_room;
      setTimeout(async()=>{
        const changed=await update(s=>{
          const r=find(joined(s),rid), c=r && find(r.cards,result);
          if(!c || c.state!=='pending')return false;
          c.yes=Object.keys(r.roles).filter(k=>k!==ME).slice(0,2);
          if(c.yes.length===2)c.state='live';
          return true;
        }).catch(()=>false);
        if(changed && active===rid)cardsChanged();
      },3000);
    }
    return result;
  }
  const writePhoto=(key,blob)=>access('photo:'+key,item=>{item.blob=blob;});
  const readPhoto=key=>access('photo:'+key,item=>need(item.blob,'ไม่พบรูปในเครื่อง'),false);
  const since=Date.now()-240000;
  return {
    simulated:true,temporary,user:()=>self,rpc,
    profile:()=>update(s=>s.profile,false),
    updateProfile:patch=>update(s=>Object.assign(s.profile,patch)),
    upload:writePhoto,downloadOf:(_,key)=>readPhoto(key),
    async uploadRoomPhoto(roomId,blob,small){
      const key=roomId+'/'+id()+'.jpg';
      await writePhoto(key,blob);
      if(small)await writePhoto(key.replace(/\.jpg$/,'.s.jpg'),small);
      return key;
    },
    downloadRoomPhoto:key=>readPhoto(key).catch(()=>readPhoto(key.replace(/\.s\.jpg$/,'.jpg'))),
    live({onCast,onCards,onPresence}){
      cast=onCast;cardsChanged=onCards;
      let mine={},paused=false;
      return {
        room(key){members=roster.get(key)||[];active=key;},
        connected:()=>!!active && !paused,
        pause(){paused=true;},resume(){paused=false;},
        online:()=>new Map(members.filter(m=>m.id!=='fah' && !blocked.includes(m.id)).map(m=>[m.id,m.me?mine:m.id==='ton'?{study:{what:'ทบทวนชีวะ',since,paused:false}}:{}])),
        track(meta){mine=meta;queueMicrotask(onPresence);},
        cardsChanged(){},
        cast(event,p){
          if(event==='cheer' && members.some(m=>m.id==='ton'))setTimeout(()=>onCast('cheer',{from:'ton',e:p.e}),700);
        }
      };
    }
  };
}
