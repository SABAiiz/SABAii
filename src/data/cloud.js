// คุยกับหลังบ้าน (Supabase โปรเจกต์ "sabaii") ด้วย fetch ล้วน — ไม่มีไลบรารี ไม่มีขั้นตอน build
// บัญชี: โปรไฟล์ในตาราง profiles (สร้างเองตอนสมัคร) · เข้าสู่ระบบด้วย Google / Facebook / Apple (OAuth + PKCE) หรืออีเมล (รหัสทางอีเมล 6–8 หลัก) · ข้อมูล: ตาราง items + ฟังก์ชัน sync_push · รูป + เนื้อหาหน้าสมุด: Storage "attachments"
import { tr, trText } from '../i18n.js';
/** ชื่อไฟล์รูปย่อของรูปกระดาน (0.33) */
const ROOM_PHOTO = /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/;
export const smallPhoto = name => name.replace(/\.jpg$/, '') + '.s.jpg';
export const SUPABASE_URL = 'https://mojdvfzalfemenpxsoub.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_fEGsNd2FTZw-7mLK90Nlhg_rmulCvqC'; // คีย์สาธารณะ (ใส่ในแอปได้) — สิทธิ์จริงคุมด้วย RLS
const AUTH_KEY = 'sabaii-auth', PKCE_KEY = 'sabaii-pkce';
/** 0.53.71 รูปโปรไฟล์ที่ตั้งเอง (บัคเก็ต avatars · migration 0029) · จำไว้ในเครื่อง { id, url } — session จาก Google มีแต่รูป Google */
const AVATAR_KEY = 'sabaii-avatar';
const AVATAR_URL = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/avatars\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{6,60}\.jpg$/;
const BUCKET = 'attachments';
/** 0.53.49 rpc ที่อ่านอย่างเดียวตอนเปิดหน้า → มีเวลารอสูงสุด (เขียน/อัปโหลด/เข้าสู่ระบบ ไม่ตัด กันทำซ้ำ) */
/** 0.53.69 rpc ที่แอปเรียกเองเบื้องหลัง (ไม่ได้มาจากการแตะ) → ไม่โชว์แถบโหลด ไม่ล็อกปุ่ม · ที่เหลือทุกตัว = ปุ่มที่เพิ่งแตะหมุน/กดซ้ำไม่ได้จนเซิร์ฟเวอร์ตอบ (ui/kit.js whileBusy) */
const QUIET = new Set(['room_seen', 'room_chat_read', 'room_card_reach', 'room_card_like', 'push_public_key', 'push_subscribe']); // push_subscribe: ส่งซ้ำเองตอนเปิดแอป (ตอนกดเปิดแจ้งเตือน ปุ่มหมุนจาก notify.js enable อยู่แล้ว)
const READS = new Set(['room_mine', 'room_view', 'room_chat_unread', 'room_chat_channels', 'room_chat_list', 'room_chat_reads', 'profile_card', 'friends_mine', 'notes_saved', 'blocks_mine', 'classroom_status', 'classroom_rooms']);

/** ข้อผิดพลาดที่บอกผู้ใช้ได้ตรง ๆ · offline = ไม่มีเน็ต/ต่อเซิร์ฟเวอร์ไม่ได้ */
// 0.53.61 รหัส Postgres ที่ชั่วคราว: คำสั่งช้าเกินถูกตัด (57014) · คนใช้พร้อมกันชนกัน (40001 serialization, 40P01 deadlock)
const TRANSIENT = new Set(['57014', '40001', '40P01']);
export class CloudError extends Error {
  constructor(message, { status = 0, code = '', offline = false } = {}) { super(message); this.status = status; this.code = code; this.offline = offline; }
  /** 0.53.52 ลองใหม่แล้วอาจหาย: เน็ตหลุด/หมดเวลา · ถูกจำกัดความถี่ · เซิร์ฟเวอร์ล่มชั่วคราว (5xx ที่ไม่ได้มาจากฟังก์ชันในฐานข้อมูล)
   *  ฐานข้อมูลตอบชัดเจน (มี code เช่น P0002 "ไม่เจอผู้ใช้นี้") / 4xx = ลองกี่ครั้งก็ได้คำตอบเดิม */
  get retryable() { return this.offline || this.status === 429 || this.status >= 502 || (this.status >= 500 && !this.code) || TRANSIENT.has(this.code); }
}

const THAI = {
  access_denied: tr`ยกเลิกการเข้าสู่ระบบแล้ว`,
  bad_code_verifier: tr`ลิงก์เข้าสู่ระบบหมดอายุ ลองกดเข้าสู่ระบบอีกครั้ง`,
  flow_state_not_found: tr`ลิงก์เข้าสู่ระบบหมดอายุ ลองกดเข้าสู่ระบบอีกครั้ง`,
  flow_state_expired: tr`ลิงก์เข้าสู่ระบบหมดอายุ ลองกดเข้าสู่ระบบอีกครั้ง`,
  provider_disabled: tr`ยังเปิดวิธีเข้าสู่ระบบนี้ไม่ได้ (ผู้ดูแลต้องตั้งค่าในเซิร์ฟเวอร์ก่อน)`,
  validation_failed: tr`ยังเปิดวิธีเข้าสู่ระบบนี้ไม่ได้ (ผู้ดูแลต้องตั้งค่าในเซิร์ฟเวอร์ก่อน)`,
  otp_expired: tr`รหัสหมดอายุหรือไม่ถูกต้อง ลองขอรหัสใหม่`,
  invalid_credentials: tr`อีเมลหรือรหัสผ่านไม่ถูกต้อง`,
  email_address_invalid: tr`อีเมลนี้ใช้ไม่ได้ ตรวจตัวสะกดอีกครั้ง`,
  email_provider_disabled: tr`ยังเปิดเข้าสู่ระบบด้วยอีเมลไม่ได้ (ผู้ดูแลต้องตั้งค่าในเซิร์ฟเวอร์ก่อน)`,
  over_email_send_rate_limit: tr`ขอรหัสบ่อยเกินไป รอสักครู่แล้วลองใหม่`,
  signup_disabled: tr`ตอนนี้ยังเปิดรับสมัครบัญชีใหม่ไม่ได้`,
  over_request_rate_limit: tr`ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่`,
};

const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function memoryStorage() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
function safeStorage() { try { const s = globalThis.localStorage; s.getItem('x'); return s; } catch { return memoryStorage(); } }

export function createCloud({ url = SUPABASE_URL, key = SUPABASE_KEY, storage = safeStorage(), fetchFn = (...a) => globalThis.fetch(...a), now = () => Date.now() } = {}) {
  const listeners = new Set();
  let session = null;
  try { session = JSON.parse(storage.getItem(AUTH_KEY) || 'null'); } catch { session = null; }
  let refreshing = null;

  const save = s => {
    session = s;
    try { s ? storage.setItem(AUTH_KEY, JSON.stringify(s)) : storage.removeItem(AUTH_KEY); } catch {}
    listeners.forEach(fn => fn(user()));
  };
  const ownAvatar = () => { try { const a = JSON.parse(storage.getItem(AVATAR_KEY) || 'null'); return a && a.id === session?.user?.id && AVATAR_URL.test(a.url) ? a.url : ''; } catch { return ''; } };
  const user = () => session?.user ? { ...session.user, avatar: ownAvatar() || session.user.avatar } : null;
  /** จำรูปโปรไฟล์ที่ตั้งเอง (url ของบัคเก็ต avatars) · ค่าอื่น/ว่าง = ใช้รูปจากผู้ให้บริการ */
  const keepAvatar = v => {
    const uid = session?.user?.id; if (!uid) return;
    try { AVATAR_URL.test(v || '') ? storage.setItem(AVATAR_KEY, JSON.stringify({ id: uid, url: v })) : storage.removeItem(AVATAR_KEY); } catch {}
    listeners.forEach(fn => fn(user()));
  };
  /** ชื่อ/รูปจากผู้ให้บริการ (user_metadata) — เก็บแค่ที่ใช้แสดง */
  const person = u => u ? { id: u.id, email: u.email || '', name: u.user_metadata?.full_name || u.user_metadata?.name || '', avatar: u.user_metadata?.avatar_url || u.user_metadata?.picture || '' } : null;
  const fromAuth = j => ({
    access_token: j.access_token, refresh_token: j.refresh_token,
    expires_at: j.expires_at ? j.expires_at * 1000 : now() + (Number(j.expires_in) || 3600) * 1000,
    user: j.user ? person(j.user) : session?.user || null,
  });

  async function raw(path, { method = 'GET', body, headers = {}, token, json = true, cache, wait = 0 } = {}) {
    const h = { apikey: key, ...headers };
    if (token) h.Authorization = 'Bearer ' + token;
    if (body !== undefined && json) h['Content-Type'] = 'application/json';
    let r;
    // 0.53.49 อ่านอย่างเดียว (wait) รอนานเกิน = เลิกรอ ให้หน้าบอก "เน็ตช้า" พร้อมปุ่มลองใหม่ แทนโครงวิบวับค้างไม่จบ
    const ac = wait && typeof AbortController === 'function' ? new AbortController() : null, tm = ac ? setTimeout(() => ac.abort(), wait) : 0;
    try { r = await fetchFn(url + path, { method, headers: h, cache, body: body === undefined ? undefined : json ? JSON.stringify(body) : body, ...(ac ? { signal: ac.signal } : {}) }); }
    catch { throw new CloudError(ac?.signal.aborted ? tr`เน็ตช้ามาก รอนานเกินไป — ลองอีกครั้ง` : tr`ต่อเซิร์ฟเวอร์ไม่ได้ — ไม่มีเน็ตหรือเน็ตช้า`, { offline: true }); }
    finally { clearTimeout(tm); }
    if (r.ok) return r;
    let j = {};
    try { j = await r.json(); } catch {}
    const code = j.error_code || j.code || j.error || '';
    const msg = THAI[code] || (r.status === 429 ? THAI.over_request_rate_limit : trText(j.msg || j.message || j.error_description) || tr`เซิร์ฟเวอร์ตอบ ${r.status}`);
    throw new CloudError(msg, { status: r.status, code: String(code) });
  }

  async function refresh() {
    if (!session?.refresh_token) throw new CloudError(tr`ยังไม่ได้เข้าสู่ระบบ`, { status: 401 });
    // เปิดหลายแท็บ: refresh token ใช้ได้ครั้งเดียว — แท็บอื่นต่ออายุไปแล้ว = ใช้ของใหม่ใน storage แทนของเก่าในหน่วยความจำ
    const newer = () => { try { const s = JSON.parse(storage.getItem(AUTH_KEY) || 'null'); return s?.refresh_token && s.user?.id === session?.user?.id && s.refresh_token !== session?.refresh_token ? s : null; } catch { return null; } };
    // 0.53.68 ล้าง refreshing ทุกทางออก (รวมทางรับ token ที่แท็บอื่นต่ออายุแล้ว return ก่อน try) — ไม่งั้นรอบหน้าได้ promise เก่าที่จบแล้ว → 401 ถาวร
    //   .finally อยู่นอกตัวฟังก์ชัน = รันหลังกำหนดค่า refreshing เสมอ แม้ฟังก์ชันจบทันทีไม่มี await
    refreshing ||= (async () => {
      let s = newer();
      if (s) { session = s; if (s.expires_at - now() > 60_000) return; }
      const used = session.refresh_token;
      try {
        const r = await raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: used } });
        save(fromAuth(await r.json()));
      } catch (e) {
        if ((s = newer())) { session = s; return; } // แท็บอื่นต่ออายุตัดหน้าไป — ไม่ใช่หลุดจากระบบ
        // refresh token ใช้ไม่ได้แล้ว = ต้องเข้าสู่ระบบใหม่ · 429 (ขอบ่อยไป เช่นเน็ตโรงเรียนใช้ IP เดียวกัน) / 5xx = ลองใหม่ทีหลัง ไม่เตะออก
        if (!e.offline && [400, 401, 403].includes(e.status)) save(null);
        throw e;
      }
    })().finally(() => { refreshing = null; });
    return refreshing;
  }
  async function token() {
    if (!session) throw new CloudError(tr`ยังไม่ได้เข้าสู่ระบบ`, { status: 401 });
    if (session.expires_at - now() < 60_000) await refresh();
    return session.access_token;
  }
  /** เรียก API ในนามผู้ใช้ · token หมดอายุกลางทาง → ต่ออายุแล้วลองอีกครั้งเดียว */
  async function api(path, opts = {}) {
    try { return await raw(path, { ...opts, token: await token() }); }
    catch (e) {
      if (e.status !== 401 || !session) throw e;
      await refresh();
      return raw(path, { ...opts, token: session.access_token });
    }
  }

  return {
    user, onChange: fn => (listeners.add(fn), () => listeners.delete(fn)),

    /** ขั้น 1: ไปหน้าเลือกบัญชีของ Google / Facebook / Apple · PKCE — เก็บรหัสลับไว้ในเครื่อง ส่งไปแค่ค่าแฮช (ใครดักลิงก์กลับได้ก็ใช้แทนไม่ได้) */
    async oauthUrl(provider, returnTo) {
      const verifier = b64url(randomBytes(48));
      // crypto.subtle มีเฉพาะหน้า https/localhost — เปิดผ่าน http (เช่นลองในวง LAN) เข้าสู่ระบบไม่ได้
      //   เดิมใช้ code_challenge_method=plain แทน แต่แบบนั้นส่งรหัสลับ (verifier) ไปในลิงก์ตรง ๆ = ไม่มีการป้องกันการดักลิงก์ จึงไม่ยอมดาวน์เกรด
      const sha = globalThis.crypto?.subtle;
      if (!sha) throw new CloudError(tr`เข้าสู่ระบบต้องเปิดผ่าน https (ที่อยู่ขึ้นต้น https://) เพื่อความปลอดภัย`);
      try { storage.setItem(PKCE_KEY, verifier); } catch {}
      const challenge = b64url(new Uint8Array(await sha.digest('SHA-256', new TextEncoder().encode(verifier))));
      const q = new URLSearchParams({ provider, redirect_to: returnTo, code_challenge: challenge, code_challenge_method: 's256' });
      // Google: ให้หน้าเลือกบัญชีขึ้นทุกครั้ง — ไม่งั้นออกจากระบบแล้วกดเข้าใหม่ Google เข้าบัญชีเดิมให้เองทันที เปลี่ยนบัญชีไม่ได้
      //   Supabase ส่งค่านี้ต่อไปให้ Google ตรง ๆ
      if (provider === 'google') q.set('prompt', 'select_account');
      return `${url}/auth/v1/authorize?${q}`;
    },
    googleUrl(returnTo) { return this.oauthUrl('google', returnTo); },
    /** อีเมล: ขอรหัส (6–8 หลักตามที่ตั้งใน Supabase · บัญชีใหม่สร้างให้เอง) → ผู้ใช้กรอกรหัสที่ได้ทางอีเมล — ไม่ต้องออกจากแอป ไม่ต้องตั้งรหัสผ่าน */
    async sendEmailCode(email, { create = true } = {}) { // create: false = /hub/ (ไม่สร้างบัญชีใหม่)
      await raw('/auth/v1/otp', { method: 'POST', body: { email: String(email).trim(), create_user: create } });
    },
    async verifyEmailCode(email, code) {
      const r = await raw('/auth/v1/verify', { method: 'POST', body: { type: 'email', email: String(email).trim(), token: String(code).replace(/\D/g, '').slice(0, 8) } });
      save(fromAuth(await r.json()));
    },
    /** บัญชีผู้ตรวจแอปของ Google Play เท่านั้น (REVIEW_EMAIL ใน login.js) — ผู้ตรวจรับรหัสทางอีเมลของเราไม่ได้
        ผู้ใช้ทั่วไปไม่มีรหัสผ่านในระบบ ทางนี้จึงใช้ได้กับบัญชีนั้นบัญชีเดียว */
    async signInPassword(email, password) {
      const r = await raw('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: String(email).trim(), password: String(password) } });
      save(fromAuth(await r.json()));
    },
    /** ขั้น 2: ผู้ให้บริการส่งกลับมาที่แอปพร้อม ?code=… → แลกเป็นการเข้าสู่ระบบ · คืน true ถ้าเป็นลิงก์กลับจากการเข้าสู่ระบบ
        ยกเลิก/ล้ม → ?error=…&error_description=… (บางครั้งมาทาง #) */
    async finishRedirect(search, hash = '') {
      const q = new URLSearchParams(String(search || '').replace(/^\?/, ''));
      const hq = new URLSearchParams(String(hash || '').replace(/^#\/?/, ''));
      const err = q.get('error') || hq.get('error');
      if (err) {
        const code = q.get('error_code') || hq.get('error_code') || err;
        // 0.53.64 ไม่โชว์ error_description: มาจากลิงก์ ใครก็เขียนได้ (ข้อความหลอกบนหน้าเข้าสู่ระบบจริง)
        throw new CloudError(THAI[code] || THAI[err] || tr`เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง`, { code });
      }
      const code = q.get('code');
      if (!code) return false;
      let verifier = null;
      try { verifier = storage.getItem(PKCE_KEY); storage.removeItem(PKCE_KEY); } catch {}
      if (!verifier) throw new CloudError(tr`ลิงก์เข้าสู่ระบบนี้ไม่ได้เริ่มจากเครื่องนี้ ลองกดเข้าสู่ระบบอีกครั้ง`);
      const r = await raw('/auth/v1/token?grant_type=pkce', { method: 'POST', body: { auth_code: code, code_verifier: verifier } });
      save(fromAuth(await r.json()));
      return true;
    },
    async signOut() {
      if (session) { try { await raw('/auth/v1/logout?scope=local', { method: 'POST', token: session.access_token }); } catch {} }
      save(null);
    },

    /** แถวที่เปลี่ยนหลัง seq ที่เคยดึง เรียงตาม seq */
    async pull(after = 0, limit = 500) {
      const r = await api(`/rest/v1/items?select=kind,id,data,deleted,updated_at,seq&seq=gt.${Number(after) || 0}&order=seq.asc&limit=${limit}`,
        { headers: { 'X-Client-Info': 'sabaii-notebook-v2' } });
      return r.json();
    },
    async push(items) {
      const r = await api('/rest/v1/rpc/sync_push', { method: 'POST', body: { p_items: items } });
      return r.json();
    },
    /** 0.53.68 แถวบนคลาวด์ตาม kind+id (ใช้ตอน sync_push ไม่รับบางแถวเพราะของคลาวด์ใหม่กว่า → เอาของคลาวด์มาแทน) */
    async items(list) {
      const byKind = new Map();
      for (const { kind, id } of list) byKind.set(kind, [...(byKind.get(kind) || []), id]);
      const out = [];
      for (const [kind, ids] of byKind) {
        const q = ids.map(id => '"' + String(id).replace(/["\\]/g, '\\$&') + '"').join(',');
        const r = await api(`/rest/v1/items?select=kind,id,data,deleted,updated_at,seq&kind=eq.${encodeURIComponent(kind)}&id=in.(${encodeURIComponent(q)})`,
          { headers: { 'X-Client-Info': 'sabaii-notebook-v2' } });
        out.push(...await r.json());
      }
      return out;
    },

    async readPage(id, mutation = null, includeLegacy = false) {
      return (await api('/rest/v1/rpc/sync_page_read', { method: 'POST', body: { p_id: id, p_mutation: mutation, p_include_legacy: includeLegacy } })).json();
    },
    async writePage(id, expected, mutation, data, body, legacyBody = null) {
      return (await api('/rest/v1/rpc/sync_page_write', {
        method: 'POST', body: { p_id: id, p_expected: expected, p_mutation: mutation, p_data: data, p_body: body, p_legacy_body: legacyBody },
      })).json();
    },

    /** 0.53.71 ตั้งรูปโปรไฟล์: อัปโหลด <uid>/<สุ่ม>.jpg → เซิร์ฟเวอร์ตรวจว่าเป็นไฟล์ของเราจริง แล้วเขียนลิงก์ให้ (แก้ avatar_url ตรงไม่ได้)
        ลบรูปเก่าของตัวเองทิ้ง (ล้มก็ไม่เป็นไร) · คืน url ใหม่ */
    async setAvatar(blob) {
      const uid = user()?.id; if (!uid) throw new CloudError(tr`ยังไม่ได้เข้าสู่ระบบ`, { status: 401 });
      const old = ownAvatar(), name = `${uid}/${Date.now().toString(36)}-${b64url(randomBytes(9))}.jpg`;
      await api(`/storage/v1/object/avatars/${name}`, { method: 'POST', body: blob, json: false, headers: { 'Content-Type': 'image/jpeg', 'cache-control': '31536000' } });
      const v = await (await api('/rest/v1/rpc/profile_set_avatar', { method: 'POST', body: { p_path: name } })).json();
      keepAvatar(v);
      if (old) api('/storage/v1/object/avatars', { method: 'DELETE', body: { prefixes: [old.split('/avatars/')[1]] } }).catch(() => {});
      return v;
    },
    /** เอารูปที่ตั้งเองออก → กลับไปใช้รูปจาก Google/Facebook */
    async clearAvatar() {
      const old = ownAvatar();
      await api('/rest/v1/rpc/profile_set_avatar', { method: 'POST', body: { p_path: null } });
      keepAvatar('');
      if (old) api('/storage/v1/object/avatars', { method: 'DELETE', body: { prefixes: [old.split('/avatars/')[1]] } }).catch(() => {});
    },
    /** รูปที่ตั้งจากเครื่องอื่น: เปิดแอปแล้วอ่าน profiles.avatar_url มาจำไว้ */
    rememberAvatar: v => keepAvatar(v),
    hasOwnAvatar: () => !!ownAvatar(),
    /** รูปจากผู้ให้บริการ (Google/Facebook) ไม่ใช่รูปที่ตั้งเอง */
    accountAvatar: () => session?.user?.avatar || '',
    /** 0.68 ให้เพื่อนเห็นรูปที่เลือก (kind: photo | google | none) · เซิร์ฟเวอร์ที่ปิดการแก้ avatar_url ตรง ๆ (0028+0030) = ผ่าน profile_set_avatar · ยังไม่ปิด = แก้ตรงแบบ 0.58 */
    async linkAvatar(kind, url) {
      const path = kind === 'photo' ? String(url).split('/avatars/')[1] : kind === 'google' ? null : '';
      try { await api('/rest/v1/rpc/profile_set_avatar', { method: 'POST', body: { p_path: path } }); }
      catch (e) { if (e.status !== 404) throw e; await this.updateProfile({ avatar_url: url }); }
      keepAvatar(kind === 'photo' ? url : '');
    },

    filePath: id => `${user()?.id}/${id}`,
    async upload(id, blob) {
      await api(`/storage/v1/object/${BUCKET}/${user().id}/${encodeURIComponent(id)}`, { method: 'POST', body: blob, json: false, headers: { 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'true', 'cache-control': '31536000' } });
    },
    async download(id, cache) {
      const r = await api(`/storage/v1/object/authenticated/${BUCKET}/${user().id}/${encodeURIComponent(id)}`, { cache });
      return r.blob();
    },
    /** 0.31 รูปกระดานของการ์ดห้อง (บัคเก็ต room-photos · คนในห้องเท่านั้น) — คืน path ไว้ส่งให้ room_card_add */
    /** small (0.33) = รูปย่อ 640px เก็บคู่กันที่ <ชื่อ>.s.jpg ไว้โชว์บนกระดาน (รูปเต็มเปิดตอนดูการ์ด) · อัปไม่ผ่านก็ไม่เป็นไร คนดูจะใช้รูปเต็มแทน */
    async uploadRoomPhoto(roomId, blob, small = null) {
      const name = `${roomId}/${Date.now().toString(36)}-${b64url(randomBytes(6))}.jpg`;
      const up = (n, b) => api(`/storage/v1/object/room-photos/${n}`, { method: 'POST', body: b, json: false, headers: { 'Content-Type': b.type || 'image/jpeg', 'cache-control': '31536000' } });
      await Promise.all([up(name, blob), small && up(smallPhoto(name), small).catch(() => {})]);
      return name;
    },
    /** 0.58.1 รูปโปรไฟล์ที่เลือกเอง (บัคเก็ต avatars · สาธารณะ) — คืนลิงก์ไว้ใส่ profiles.avatar_url · 0.93 รูปเก่าลบทีหลัง (removeAvatars): ส่งไม่ผ่าน = เพื่อนยังเห็นรูปเดิม */
    async uploadAvatar(blob) {
      const uid = user()?.id;
      if (!uid) throw new CloudError(tr`ยังไม่ได้เข้าสู่ระบบ`, { status: 401 });
      const name = `${uid}/${Date.now()}.jpg`;
      await api(`/storage/v1/object/avatars/${name}`, { method: 'POST', body: blob, json: false, headers: { 'Content-Type': 'image/jpeg', 'cache-control': '31536000' } });
      return `${SUPABASE_URL}/storage/v1/object/public/avatars/${name}`;
    },
    /** ลบรูปโปรไฟล์ของเราบนเซิร์ฟเวอร์ ยกเว้น keep (ลิงก์ที่ใช้อยู่) */
    async removeAvatars(keep = '') {
      const uid = user()?.id; if (!uid) return;
      const r = await api('/storage/v1/object/list/avatars', { method: 'POST', body: { prefix: uid + '/', limit: 100, offset: 0 } });
      const files = (await r.json()).filter(f => f.name && !keep.endsWith('/' + f.name));
      if (files.length) await api('/storage/v1/object/avatars', { method: 'DELETE', body: { prefixes: files.map(f => `${uid}/${f.name}`) } });
    },
    /** 0.53.64 path มาจากการ์ด/ข้อความของเพื่อน → ต้องเป็น <ห้อง>/<ไฟล์> แบบเดียวกับ private.room_photo_ok เท่านั้น
        ('..' = ให้เครื่องทุกคนในห้องส่งคำขอพร้อม token ของตัวเองไปที่อื่นใน Supabase) */
    async downloadRoomPhoto(name) {
      if (!ROOM_PHOTO.test(String(name)) || String(name).includes('..')) throw new CloudError(tr`ที่อยู่รูปไม่ถูกต้อง`, { code: 'bad_path' });
      return (await api(`/storage/v1/object/authenticated/room-photos/${name}`)).blob();
    },
    /** 0.25 รูปที่เพื่อนแชร์ลงโปรไฟล์ (เปิดได้เฉพาะคนที่มีสิทธิ์เห็น — policy "attachments: read shared") */
    async downloadOf(owner, id) {
      const r = await api(`/storage/v1/object/authenticated/${BUCKET}/${encodeURIComponent(owner)}/${encodeURIComponent(id)}`);
      return r.blob();
    },
    /** เนื้อหาหน้าสมุด (เส้น ข้อความ ตำแหน่งรูป) เป็นไฟล์ JSON — ใหญ่เกินเก็บในแถว */
    async downloadJSON(name) { return JSON.parse(await (await this.download(name, 'no-store')).text()); },
    async removeFiles(ids) {
      if (!ids.length) return;
      await api(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: ids.map(id => `${user().id}/${id}`) } });
    },
    /** โปรไฟล์บนเซิร์ฟเวอร์ (ตาราง profiles — สร้างเองตอนสมัคร) · null = ยังไม่มี (บัญชีเพิ่งสร้างกำลังเขียน) */
    async profile() {
      const r = await api(`/rest/v1/profiles?select=*&id=eq.${encodeURIComponent(user()?.id || '')}`);
      return (await r.json())[0] || null;
    },
    /** แก้ได้แค่: display_name avatar_url locale timezone onboarded_at terms_version terms_accepted_at (role แก้ไม่ได้) */
    async updateProfile(patch) {
      const ok = ['display_name', 'avatar_url', 'locale', 'timezone', 'onboarded_at', 'terms_version', 'terms_accepted_at'];
      const body = Object.fromEntries(Object.entries(patch || {}).filter(([k]) => ok.includes(k)));
      if (!Object.keys(body).length) return this.profile();
      const r = await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(user()?.id || '')}`, { method: 'PATCH', body, headers: { Prefer: 'return=representation' } });
      return (await r.json())[0] || null;
    },
    /** เปิดแอป = ยังใช้อยู่ (เซิร์ฟเวอร์เขียนจริงอย่างมาก 1 ครั้ง / 10 นาที) · ล้มก็ไม่เป็นไร */
    /** เรียกฟังก์ชันในฐานข้อมูล (rpc) ในนามผู้ใช้ */
    async rpc(name, body = {}) {
      // 0.53.69 เจ้าของ: "ทำทั้งแอป" → ครอบที่ตัวเรียกเซิร์ฟเวอร์ตัวเดียว · การอ่านตอนเปิดหน้า (READS) มีโครงหน้า/แถบของหน้านั้นเองอยู่แล้ว
      const hook = globalThis.sabaiiBusy;
      if (hook && !READS.has(name) && !QUIET.has(name)) return hook(() => this.rpcNow(name, body));
      return this.rpcNow(name, body);
    },
    async rpcNow(name, body = {}) {
      const wait = READS.has(name) ? 20e3 : 0;
      const go = (async () => {
        const r = await api(`/rest/v1/rpc/${name}`, { method: 'POST', body, wait });
        const t = await r.text?.();
        try { return t ? JSON.parse(t) : null; } catch { return t; }
      })();
      if (!wait) return go;
      // 0.53.56 (รีวิว) เวลา 20 วิของการอ่านนับทั้งก้อน: ต่ออายุ token + รอหัวคำตอบ + รับเนื้อข้อมูล
      //   ไม่ตัดการต่ออายุทิ้ง (Supabase หมุน refresh token — ตัดกลางทางอาจโดนจับว่าใช้ซ้ำแล้วหลุดจากระบบ) แค่เลิกรอ ปล่อยให้จบเองเบื้องหลัง
      go.catch(() => {});
      let tm;
      const late = new Promise((_, no) => { tm = setTimeout(() => no(new CloudError(tr`เน็ตช้ามาก รอนานเกินไป — ลองอีกครั้ง`, { offline: true })), wait); });
      try { return await Promise.race([go, late]); } finally { clearTimeout(tm); }
    },
    /** เรียก Edge Function ในนามผู้ใช้ */
    async fn(name, body = {}) { return (await api(`/functions/v1/${name}`, { method: 'POST', body })).json(); },
    /** 0.99.52 /hub/: รูปที่ถูกรายงาน (นโยบายในฐานข้อมูลให้แอดมินเปิดได้เฉพาะไฟล์ในรายงาน) */
    async reportedPhoto(bucket, path) { return (await api(`/storage/v1/object/authenticated/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`)).blob(); },
    /** ที่อยู่ช่องสด (Supabase Realtime) + token ของผู้ใช้ — ใช้ใน data/live.js */
    async liveInfo() { return { url: url.replace(/^http/, 'ws') + `/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`, token: await token() }; },
    async touch(version = '') {
      // 0.99.52 บอกรุ่นแอปด้วย (หลังบ้านรู้ว่าบั๊กเริ่มที่รุ่นไหน) · ยังไม่ได้รัน migration 0033 = เซิร์ฟเวอร์ไม่รู้จัก app_opened (404) → ส่งแบบเดิม
      const old = () => api('/rest/v1/rpc/touch_last_seen', { method: 'POST', body: {} });
      try { if (version) await api('/rest/v1/rpc/app_opened', { method: 'POST', body: { p_version: version } }); else await old(); } catch (e) { if (version && e.status === 404) try { await old(); } catch {} }
    },
    /** 0.99.52 ส่ง error ของแอป (data/errlog.js) · ยังไม่เข้าสู่ระบบก็ส่งได้ · ไม่ต่ออายุ token เพื่อเรื่องนี้ */
    async logError(row) { await raw('/rest/v1/rpc/log_client_error', { method: 'POST', body: { p: row }, token: session && session.expires_at > now() ? session.access_token : undefined }); },
    /** ประวัติบัญชีล่าสุด (สมัคร · เข้าสู่ระบบ · ผูกวิธีเข้าใหม่) */
    async accountEvents(limit = 20) {
      const r = await api(`/rest/v1/account_events?select=type,provider,created_at&order=created_at.desc&limit=${Number(limit) || 20}`);
      return r.json();
    },
    /** ลบบัญชีถาวร: รูปทั้งหมด → แถวทั้งหมด + บัญชี (ฝั่งเซิร์ฟเวอร์) → ออกจากระบบ · reason = เหตุผล (ไม่ใส่ก็ได้ เก็บแบบไม่ระบุตัวตน) */
    async deleteAccount(reason = '') {
      const uid = user()?.id;
      if (!uid) throw new CloudError(tr`ยังไม่ได้เข้าสู่ระบบ`, { status: 401 });
      for (;;) {
        const r = await api(`/storage/v1/object/list/${BUCKET}`, { method: 'POST', body: { prefix: uid + '/', limit: 1000, offset: 0 } });
        const files = (await r.json()).filter(f => f.name);
        if (!files.length) break;
        await api(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: files.map(f => `${uid}/${f.name}`) } });
        if (files.length < 1000) break;
      }
      // 0.41 รูปที่ฉันอัปโหลดในห้อง (การ์ด + แชท · บัคเก็ต room-photos) — ลบให้หมดก่อน ไม่งั้นค้างอยู่ในห้องหลังลบบัญชี
      const roomPics = await (await api('/rest/v1/rpc/my_room_photos', { method: 'POST', body: {} })).json();
      for (let i = 0; Array.isArray(roomPics) && i < roomPics.length; i += 500)
        await api('/storage/v1/object/room-photos', { method: 'DELETE', body: { prefixes: roomPics.slice(i, i + 500) } });
      // 0.53.71 รูปโปรไฟล์ที่ตั้งเอง (บัคเก็ต avatars เป็น public = ค้างไว้ก็ยังเปิดได้) · ยังไม่ได้รัน 0029 (ไม่มีบัคเก็ต) = ข้าม
      try {
        const r = await api(`/storage/v1/object/list/avatars`, { method: 'POST', body: { prefix: uid + '/', limit: 1000, offset: 0 } });
        const pics = (await r.json()).filter(f => f.name).map(f => `${uid}/${f.name}`);
        if (pics.length) await api('/storage/v1/object/avatars', { method: 'DELETE', body: { prefixes: pics } });
      } catch (e) { if (e.offline || ![400, 404].includes(e.status)) throw e; }
      try { storage.removeItem(AVATAR_KEY); } catch {}
      await api('/rest/v1/rpc/delete_my_account', { method: 'POST', body: reason ? { p_reason: String(reason).slice(0, 500) } : {} });
      save(null);
    },
  };
}
