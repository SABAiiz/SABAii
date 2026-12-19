//! ทำรูปโน้ตให้ชัด: ลบเงา พื้นขาวขึ้น ตัวหนังสือเข้มขึ้น (กระดาน/กระดาษมืด = พื้นเรียบ ชอล์กสว่างขึ้น)
//! JavaScript (src/features/enhance.js) ขอที่ด้วย `alloc` เทพิกเซล RGBA ลงไป เรียก `enhance` แล้วอ่านผลจากที่เดิม
//! build: sh scripts/build-wasm.sh → assets/wasm/photo.wasm (ไฟล์นั้นอยู่ใน git เพราะ Vercel ไม่มี Rust)

const TILE: usize = 24;
const MAX_PIXELS: usize = 24_000_000;

/// แกนกลาง: แก้ `px` (RGBA) ในที่เดิม · คืน false ถ้าขนาดไม่ตรง
pub fn enhance_rgba(px: &mut [u8], w: usize, h: usize) -> bool {
    match w.checked_mul(h) {
        Some(n) if n > 0 && n <= MAX_PIXELS && px.len() == n * 4 => {}
        _ => return false,
    }
    let (gw, gh) = (w.div_ceil(TILE), h.div_ceil(TILE));
    let dark = is_board(px, w, h, gw, gh);

    // 1) สีพื้นของแต่ละช่อง: กระดาษ = ค่าสว่าง (90%) · กระดานดำ = ค่ากลาง (ชอล์กเป็นส่วนน้อย)
    let mut bg = vec![[0f32; 3]; gw * gh];
    for gy in 0..gh {
        for gx in 0..gw {
            bg[gy * gw + gx] = tile_background(px, w, h, gx, gy, if dark { 0.5 } else { 0.9 });
        }
    }
    // ช่องที่หมึกทึบเต็มช่องจะมืดกว่ากระดาษจริง → ขยายด้วยค่าสว่างของเพื่อนบ้าน แล้วหดกลับด้วยค่ามืด
    // (closing: ถมหลุมมืด แต่เงาที่ไล่ระดับยังเท่าเดิม · ขยายอย่างเดียวทำให้กระดาษในเงาขาวไม่สุด)
    if !dark {
        bg = neighbours(&bg, gw, gh, false, f32::max, |v, _| v);
        bg = neighbours(&bg, gw, gh, false, f32::min, |v, _| v);
    }
    for _ in 0..2 {
        bg = neighbours(&bg, gw, gh, true, |a, b| a + b, |v, n| v / n);
    }

    // 2) หารด้วยพื้น (กระดาษ) หรือลบพื้นออก (กระดาน) แล้วเพิ่มความต่าง
    let curve = paper_curve();
    let base = if dark { mean(&bg) } else { [0.0; 3] };
    let columns: Vec<(usize, usize, f32)> = (0..w).map(|x| grid_at(x, gw)).collect();
    let mut row = vec![[0f32; 3]; gw];
    for (y, line) in px.chunks_exact_mut(w * 4).enumerate() {
        let (y0, y1, fy) = grid_at(y, gh);
        for (gx, r) in row.iter_mut().enumerate() {
            for c in 0..3 {
                r[c] = lerp(bg[y0 * gw + gx][c], bg[y1 * gw + gx][c], fy);
            }
        }
        for (p, &(x0, x1, fx)) in line.chunks_exact_mut(4).zip(&columns) {
            for c in 0..3 {
                let paper = lerp(row[x0][c], row[x1][c], fx);
                let v = p[c] as f32;
                p[c] = if dark {
                    (base[c] * 0.8 + (v - paper) * 1.7).clamp(0.0, 255.0) as u8
                } else {
                    // เพดาน 3 เท่า: มุมรูปที่ดำสนิทไม่ใช่เงาบนกระดาษ ไม่ดึงจนเป็นเม็ดสี
                    curve[(v * (255.0 / paper.max(85.0))).min(255.0) as usize]
                };
            }
        }
    }
    true
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

/// พิกเซลนี้อยู่ระหว่างกลางช่องไหนสองช่อง
fn grid_at(i: usize, n: usize) -> (usize, usize, f32) {
    let t = ((i as f32 + 0.5) / TILE as f32 - 0.5).clamp(0.0, (n - 1) as f32);
    let a = t as usize;
    (a, (a + 1).min(n - 1), t - a as f32)
}

/// เส้นโค้งของกระดาษ: ใกล้ขาว = ขาวเลย · หมึก = เข้มขึ้น
fn paper_curve() -> [u8; 256] {
    let mut t = [0u8; 256];
    for (i, v) in t.iter_mut().enumerate() {
        let x = ((i as f32 / 255.0 - 0.12) / (0.90 - 0.12)).clamp(0.0, 1.0);
        let s = x * x * (3.0 - 2.0 * x);
        *v = (lerp(x, s, 0.6) * 255.0 + 0.5) as u8;
    }
    t
}

fn luma(p: &[u8]) -> usize {
    (p[0] as usize * 54 + p[1] as usize * 183 + p[2] as usize * 19) >> 8
}

/// กระดานดำ (ชอล์กสว่างบนพื้นมืด) หรือกระดาษ (หมึกมืดบนพื้นสว่าง)
/// ดูทีละช่องว่าพื้น (ค่ากลาง) อยู่ชิดด้านมืดหรือด้านสว่าง แล้วนับเสียง · ไม่ดูความมืดทั้งรูป: กระดาษบนโต๊ะดำหรือในเงาจะถูกมองเป็นกระดาน
fn is_board(px: &[u8], w: usize, h: usize, gw: usize, gh: usize) -> bool {
    let (mut board, mut paper) = (0u32, 0u32);
    for gy in 0..gh {
        for gx in 0..gw {
            let mut hist = [0u32; 256];
            let mut n = 0u32;
            for y in (gy * TILE..((gy + 1) * TILE).min(h)).step_by(2) {
                for x in (gx * TILE..((gx + 1) * TILE).min(w)).step_by(2) {
                    hist[luma(&px[(y * w + x) * 4..])] += 1;
                    n += 1;
                }
            }
            let (lo, mid, hi) = (rank(&hist, n / 20), rank(&hist, n / 2), rank(&hist, n - 1 - n / 20));
            if hi - lo < 24 {
                continue; // ช่องเรียบ ไม่มีตัวหนังสือ
            }
            if mid < 130 && (mid - lo) * 2 < hi - mid {
                board += 1;
            } else if (hi - mid) * 2 < mid - lo {
                paper += 1;
            }
        }
    }
    board > paper
}

/// ค่าแรกที่มีตัวนับสะสมเกิน `k`
fn rank(hist: &[u32; 256], k: u32) -> usize {
    let mut seen = 0;
    for (i, &c) in hist.iter().enumerate() {
        seen += c;
        if seen > k {
            return i;
        }
    }
    255
}

fn tile_background(px: &[u8], w: usize, h: usize, gx: usize, gy: usize, q: f32) -> [f32; 3] {
    let mut hist = [[0u32; 256]; 3];
    let mut n = 0u32;
    for y in (gy * TILE..((gy + 1) * TILE).min(h)).step_by(2) {
        for x in (gx * TILE..((gx + 1) * TILE).min(w)).step_by(2) {
            let i = (y * w + x) * 4;
            for c in 0..3 {
                hist[c][px[i + c] as usize] += 1;
            }
            n += 1;
        }
    }
    let k = ((n as f32 * q) as u32).min(n - 1);
    [0, 1, 2].map(|c| rank(&hist[c], k) as f32)
}

/// รวมค่าช่องรอบ ๆ ข้างละ 2 (แนวนอนแล้วแนวตั้ง) ด้วย `fold` แล้วจบด้วย `done(ค่ารวม, จำนวน)`
/// even = ใกล้ขอบรูปมองสองข้างเท่ากัน (ค่าเฉลี่ยไม่เอียงไปด้านใน เงาที่ขอบรูปจึงลบได้สุด)
fn neighbours(src: &[[f32; 3]], gw: usize, gh: usize, even: bool, fold: fn(f32, f32) -> f32, done: fn(f32, f32) -> f32) -> Vec<[f32; 3]> {
    let pass = |src: &[[f32; 3]], horizontal: bool| {
        let mut out = vec![[0f32; 3]; src.len()];
        for y in 0..gh {
            for x in 0..gw {
                let (at, len) = if horizontal { (x, gw) } else { (y, gh) };
                let r = if even { at.min(len - 1 - at).min(2) } else { 2 };
                let (a, b) = (at.saturating_sub(r), (at + r).min(len - 1));
                let pick = |k: usize| if horizontal { src[y * gw + k] } else { src[k * gw + x] };
                let mut acc = pick(a);
                for k in a + 1..=b {
                    let v = pick(k);
                    for c in 0..3 {
                        acc[c] = fold(acc[c], v[c]);
                    }
                }
                out[y * gw + x] = acc.map(|v| done(v, (b - a + 1) as f32));
            }
        }
        out
    };
    pass(&pass(src, true), false)
}

fn mean(v: &[[f32; 3]]) -> [f32; 3] {
    [0, 1, 2].map(|c| v.iter().map(|p| p[c]).sum::<f32>() / v.len() as f32)
}

/* ---------- ประตูให้ JavaScript ---------- */

/// ขอที่ `len` ไบต์ · 0 = ขอไม่ได้
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    if len == 0 || len > MAX_PIXELS * 4 {
        return std::ptr::null_mut();
    }
    let mut v: Vec<u8> = Vec::new();
    if v.try_reserve_exact(len).is_err() {
        return std::ptr::null_mut();
    }
    v.resize(len, 0);
    Box::into_raw(v.into_boxed_slice()) as *mut u8
}

/// คืนที่
/// # Safety
/// `ptr` และ `len` ต้องมาจาก `alloc` ครั้งเดียวกัน และคืนได้ครั้งเดียว
#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
    }
}

/// 1 = เสร็จ · 0 = ขนาดไม่ถูก (ไม่แตะรูป)
/// # Safety
/// `ptr` ต้องมาจาก `alloc(w * h * 4)`
#[no_mangle]
pub unsafe extern "C" fn enhance(ptr: *mut u8, w: usize, h: usize) -> u32 {
    let len = match w.checked_mul(h).and_then(|n| n.checked_mul(4)) {
        Some(n) if !ptr.is_null() && n > 0 && n <= MAX_PIXELS * 4 => n,
        _ => return 0,
    };
    enhance_rgba(std::slice::from_raw_parts_mut(ptr, len), w, h) as u32
}
