package app.sabaii;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;

import org.json.JSONObject;

import java.util.Calendar;

/**
 * ฉากการ์ดงาน: สมุดป๊อปอัปชุดเดียวกับการ์ดแชร์งาน (src/features/slippop.js ฉาก t-) ตัดเหลือช่วงที่เห็น เก็บเป็น 3 ชั้น
 * shade = เงา · cover = ปกกับแถบปฏิทิน (ย้อมสีวิชา) · paper = หน้าสมุด ดินสอ ปฏิทิน · ตัวหนังสือบนการ์ดเป็น TextView ใน widget_card.xml
 */
final class Card {
    /** ช่วงของฉาก 1080×1250 ที่ตัดมา + ปฏิทิน (ซ้าย บน ขวา) */
    private static final float X0 = 40, Y0 = 520, X1 = 1080, Y1 = 1120, CAL_L = 609.2f, CAL_T = 549.9f, CAL_R = 962;
    private static final int INK = 0xFF16204A;

    private Card() {}

    /** การ์ดย่อขยายจากขนาดออกแบบ 352×200 */
    static float unit(int w, int h) {
        return Math.max(.7f, Math.min(1.6f, Math.min(w / 352f, h / 200f)));
    }

    static int mix(int a, int b, float t) {
        return Color.rgb(Math.round(Color.red(a) * (1 - t) + Color.red(b) * t), Math.round(Color.green(a) * (1 - t) + Color.green(b) * t), Math.round(Color.blue(a) * (1 - t) + Color.blue(b) * t));
    }

    /** สีสว่าง (เหลือง ส้มอ่อน) = ตัวหนังสือบนสีนี้ต้องเข้ม · กติกาเดียวกับ lightOn ใน slippop.js */
    static boolean bright(int c) {
        return Color.red(c) * .3 + Color.green(c) * .59 + Color.blue(c) * .11 > 150;
    }

    /** w h = ขนาดการ์ดเป็น dp · t = งาน (null = ปฏิทินวันนี้) */
    static Bitmap draw(Context c, int w, int h, int color, JSONObject t) {
        float d = Math.min(3, c.getResources().getDisplayMetrics().density), u = unit(w, h), s = .29f * u;
        Bitmap out = Bitmap.createBitmap(Math.max(1, Math.round(w * d)), Math.max(1, Math.round(h * d)), Bitmap.Config.ARGB_8888);
        Bitmap flat = Bitmap.createBitmap(out.getWidth(), out.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas k = new Canvas(flat);
        k.drawColor(mix(Color.WHITE, color, .22f)); // สีวิชาแบบพาสเทล
        k.scale(d, d);
        k.translate(w - 291 * u, h - 282 * u); // ยึดมุมขวาล่าง
        k.scale(s, s);
        RectF at = new RectF(X0, Y0, X1, Y1);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        p.setColorFilter(new PorterDuffColorFilter(mix(color, INK, .45f), PorterDuff.Mode.SRC_IN));
        p.setAlpha(70);
        layer(c, k, R.drawable.widget_book_shade, at, p);
        p.setAlpha(255);
        p.setColorFilter(new PorterDuffColorFilter(color, PorterDuff.Mode.MULTIPLY));
        layer(c, k, R.drawable.widget_book_cover, at, p);
        p.setColorFilter(null);
        layer(c, k, R.drawable.widget_book_paper, at, p);
        calendar(c, k, color, t);

        Paint r = new Paint(Paint.ANTI_ALIAS_FLAG);
        r.setShader(new BitmapShader(flat, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        new Canvas(out).drawRoundRect(new RectF(0, 0, out.getWidth(), out.getHeight()), 26 * d, 26 * d, r);
        flat.recycle();
        return out;
    }

    private static void layer(Context c, Canvas k, int res, RectF at, Paint p) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inScaled = false;
        Bitmap b = BitmapFactory.decodeResource(c.getResources(), res, o);
        k.drawBitmap(b, new Rect(0, 0, b.getWidth(), b.getHeight()), at, p);
        b.recycle();
    }

    private static void calendar(Context c, Canvas k, int color, JSONObject t) {
        Integer n = t == null ? Integer.valueOf(0) : Due.days(t);
        float n0 = (CAL_R - CAL_L) / 209.6f, x = (CAL_L + CAL_R) / 2, y = CAL_T + 58 * n0;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(font(c));
        p.setTextAlign(Paint.Align.CENTER);
        p.setColor(INK);
        if (n == null) {
            p.setTextSize(36 * n0);
            k.drawText("ยังไม่", x, y + 72 * n0, p);
            k.drawText("กำหนดวัน", x, y + 118 * n0, p);
            return;
        }
        Calendar day = Calendar.getInstance();
        day.add(Calendar.DAY_OF_MONTH, n);
        p.setTextSize(102 * n0);
        k.drawText(String.valueOf(day.get(Calendar.DAY_OF_MONTH)), x, y + 90 * n0, p);
        p.setTextSize(33 * n0);
        k.drawText(Due.MON[day.get(Calendar.MONTH)], x, y + 133 * n0, p);
        p.setTextSize(48);
        p.setColor(bright(color) ? INK : Color.WHITE);
        k.drawText(Due.DOW[day.get(Calendar.DAY_OF_WEEK) - 1].replace("วัน", ""), x, CAL_T + 64, p);
    }

    private static Typeface font(Context c) {
        if (Build.VERSION.SDK_INT >= 26) try { return c.getResources().getFont(R.font.lineseed_bold); } catch (Exception e) { /* ใช้ฟอนต์เครื่อง */ }
        return Typeface.DEFAULT_BOLD;
    }
}
