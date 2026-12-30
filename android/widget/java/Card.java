package app.sabaii;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

import org.json.JSONObject;

/** การ์ดตัวละครสมุด (0.99.106): หนึ่งอารมณ์ หนึ่งประโยค ตามงานที่ใกล้ส่งที่สุด · ภาพจาก scripts/mascot.cjs วาดบนการ์ด 368×172 ชิดขวาล่าง */
enum Card {
    //        พื้น        ตัวหนังสือ   ภาพ                       ระยะจากขอบขวาถึงขอบซ้ายสุดของตัวละคร
    LATER(0xFFD9D0FF, 0xFF0B1B4D, R.drawable.mascot_later, 182),
    TOMORROW(0xFFFFC7B5, 0xFF0B1B4D, R.drawable.mascot_tomorrow, 168),
    TODAY(0xFFF4604F, 0xFFFFFFFF, R.drawable.mascot_today, 162),
    OVERDUE(0xFF2A3374, 0xFFFFFFFF, R.drawable.mascot_overdue, 164),
    DONE(0xFFB9EBD0, 0xFF0B1B4D, R.drawable.mascot_done, 168),
    QUIET(0xFFBFE1FF, 0xFF0B1B4D, R.drawable.mascot_quiet, 136);

    static final int PAD = 22; // ขอบซ้ายของข้อความ (dp)
    final int bg, ink, art, left;

    Card(int bg, int ink, int art, int left) {
        this.bg = bg;
        this.ink = ink;
        this.art = art;
        this.left = left;
    }

    /** อารมณ์ของงาน: เลยกำหนด · วันนี้ · พรุ่งนี้ · ยังไม่ถึง/ไม่มีวันส่ง */
    static Card of(JSONObject t) {
        Integer n = Due.days(t);
        return n == null || n > 1 ? LATER : n < 0 ? OVERDUE : n == 0 ? TODAY : TOMORROW;
    }

    /** ขนาดตัวละครต่อขนาดการ์ด (w h = dp) */
    static float unit(int w, int h) {
        return Math.min(1.5f, Math.min(h / 172f, w / 352f));
    }

    /** ที่ว่างให้ข้อความ (dp) ก่อนชนตัวละคร */
    float room(int w, int h) {
        return Math.max(90, w - PAD - left * unit(w, h) - 6);
    }

    /** ขนาดตัวหนังสือบรรทัดใหญ่ (dp): ใหญ่สุดที่ยังไม่ชนตัวละคร */
    float fit(Context c, String s, int w, int h) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        try { p.setTypeface(android.os.Build.VERSION.SDK_INT >= 26 ? c.getResources().getFont(R.font.lineseed_bold) : Typeface.DEFAULT_BOLD); } catch (Exception e) { p.setTypeface(Typeface.DEFAULT_BOLD); }
        p.setTextSize(100);
        float max = Math.min(36, 34 * unit(w, h) + 1);
        return Math.max(16, Math.min(max, room(w, h) * 100 / Math.max(1, p.measureText(s)) * .98f));
    }

    Bitmap draw(Context c, int w, int h) {
        float d = c.getResources().getDisplayMetrics().density, u = unit(w, h) * d;
        int pw = Math.max(1, Math.round(w * d)), ph = Math.max(1, Math.round(h * d));
        Bitmap flat = Bitmap.createBitmap(pw, ph, Bitmap.Config.ARGB_8888), out = Bitmap.createBitmap(pw, ph, Bitmap.Config.ARGB_8888);
        Canvas k = new Canvas(flat);
        k.drawColor(bg);
        k.drawBitmap(BitmapFactory.decodeResource(c.getResources(), art), null, new RectF(pw - 200 * u, ph - 232 * u, pw, ph), new Paint(Paint.FILTER_BITMAP_FLAG));
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new BitmapShader(flat, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)); // มุมมนในภาพ: Android ก่อน 12 ตัดมุมเองไม่ได้
        new Canvas(out).drawRoundRect(new RectF(0, 0, pw, ph), 28 * d, 28 * d, p);
        return out;
    }
}
