import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemo } from '../src/data/alt-demo.js';

test('ALT: local room, join, settings, owner transfer and leave', async () => {
  const {rpc}=await createDemo();
  assert.equal((await rpc('room_mine')).length,2);
  await assert.rejects(rpc('room_join',{p_code:'NOT000'}));
  assert.equal((await rpc('room_join',{p_code:'ALT416'})).kind,'club');
  const room=await rpc('room_create',{p_name:'QA',p_kind:'group'});
  const p={p_room:room.id};
  await rpc('room_rename',{...p,p_name:'New QA'});
  await rpc('room_set_theme',{...p,p_preset:'sky'});
  await rpc('room_head_transfer',{...p,p_user:'mint'});
  const v=await rpc('room_view',p);
  assert.equal(v.room.name,'New QA');
  assert.equal(v.room.theme.p,'sky');
  assert.equal(v.room.my_role,'member');
  await rpc('room_leave',p);
  await assert.rejects(rpc('room_view',p));
  assert.equal((await rpc('room_join',{p_code:room.code})).id,room.id);
});

test('ALT: vote, share, status, assignment, RSVP, edit and delete', async()=>{
  const {rpc}=await createDemo();
  const p={p_room:(await rpc('room_mine'))[0].id};
  const cards=async()=> (await rpc('room_view',p)).cards;
  const pending=(await cards()).find(c=>c.state==='pending');
  assert.equal(await rpc('room_card_vote',{p_card:pending.id,p_vote:'yes'}),'live');
  const p_card=await rpc('room_card_add',{...p,p_title:'QA'});
  await rpc('room_card_set',{p_card,p_status:'done'});
  await rpc('room_card_own',{p_card,p_on:true});
  await rpc('room_card_edit',{p_card,p_title:'Done'});
  const c=(await cards()).find(x=>x.id===p_card);
  assert.equal(c.title,'Done');assert.equal(c.done,1);assert.equal(c.owners.length,1);
  const event=(await cards()).find(x=>x.kind==='event');
  await rpc('room_card_set',{p_card:event.id,p_status:'going'});
  assert.equal((await cards()).find(x=>x.id===event.id).going.length,1);
  await rpc('room_card_delete',{p_card});
  assert.ok(!(await cards()).some(x=>x.id===p_card));
});

test('ALT: chat, scripted reply, reaction, photo, edit and delete', async()=>{
  const cloud=await createDemo(), {rpc}=cloud;
  const p_room=(await rpc('room_mine'))[0].id;
  const p_channel=await rpc('room_channel_add',{p_room,p_name:'QA'});
  const sent=await rpc('room_chat_send',{p_channel,p_body:'งานส่งวันไหน'});
  const list=()=>rpc('room_chat_list',{p_channel});
  await rpc('room_chat_react',{p_msg:sent.id,p_emoji:'👍',p_on:true});
  await new Promise(resolve=>setTimeout(resolve,1650));
  const messages=await list();
  assert.equal(messages.length,2);assert.equal(messages[1].reply.id,sent.id);
  assert.match(messages[1].body,/ส่งวันที่/);
  assert.equal(messages[0].reactions[0].n,1);
  await rpc('room_chat_edit',{p_msg:sent.id,p_body:'ok'});
  assert.equal((await list())[0].body,'ok');
  await rpc('room_chat_delete',{p_msg:sent.id});
  assert.equal((await list())[1].reply.body,undefined);
  const path=await cloud.uploadRoomPhoto(p_room,new Blob(['large']),new Blob(['small']));
  assert.equal(await (await cloud.downloadRoomPhoto(path)).text(),'large');
  assert.equal(await (await cloud.downloadRoomPhoto(path.replace('.jpg','.s.jpg'))).text(),'small');
});

test('ALT: friends, notes, block and isolation between stores', async()=>{
  const {rpc}=await createDemo();
  const {incoming}=await rpc('friends_mine');
  await rpc('friend_respond',{p_user:incoming[0].id,p_accept:true});
  assert.equal((await rpc('friends_mine')).friends.length,2);
  const note=(await rpc('profile_card',{p_user:'mint'})).notes[0];
  await rpc('note_save',{p_note:note.id,p_on:true});
  assert.equal((await rpc('notes_saved')).length,1);
  await rpc('user_block',{p_user:'mint',p_on:true});
  assert.equal((await rpc('notes_saved')).length,0);
  assert.equal((await (await createDemo()).rpc('blocks_mine')).length,0);
  await assert.rejects(rpc('unknown_operation'));
});

test('ALT: a restored room keeps presence even when the view arrives first', async()=>{
  const demo=await createDemo();
  const [room]=await demo.rpc('room_mine');
  await demo.rpc('room_view',{p_room:room.id});
  const live=demo.live({});
  live.room(room.id);
  assert.equal(live.online().size,3);
  assert.equal(live.online().get('ton').study.what,'ทบทวนชีวะ');
});
