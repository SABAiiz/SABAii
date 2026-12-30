package app.sabaii;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;

/** กล่อง "ถ่ายรูป": รูปกระดานจริงแบบในแอป · วาดเป็นภาพตามขนาดจริงของกล่อง เพราะวิดเจ็ตบน Android ก่อน 12 ตัดมุมรูปเองไม่ได้ */
final class Board {
    private Board() {}

    /** w h = dp · fade = จางเป็นขาวด้านล่างให้วางชื่อกล่อง */
    static Bitmap tile(Context c, int w, int h, boolean fade) {
        float d = c.getResources().getDisplayMetrics().density;
        int pw = Math.max(1, Math.round(w * d)), ph = Math.max(1, Math.round(h * d));
        Bitmap photo = BitmapFactory.decodeResource(c.getResources(), R.drawable.widget_board);
        Bitmap out = Bitmap.createBitmap(pw, ph, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(out);
        RectF box = new RectF(0, 0, pw, ph);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        float s = Math.max((float) pw / photo.getWidth(), (float) ph / photo.getHeight());
        Matrix m = new Matrix();
        m.setScale(s, s);
        m.postTranslate((pw - photo.getWidth() * s) / 2, (ph - photo.getHeight() * s) / 2);
        BitmapShader sh = new BitmapShader(photo, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        sh.setLocalMatrix(m);
        p.setShader(sh);
        cv.drawRoundRect(box, 24 * d, 24 * d, p);
        p.setShader(fade ? new LinearGradient(0, 0, 0, ph, new int[]{0x260B1B4D, 0x00FFFFFF, 0xFFFFFFFF, 0xFFFFFFFF}, new float[]{0, .3f, .62f, 1}, Shader.TileMode.CLAMP)
            : new LinearGradient(0, 0, 0, ph, 0x330B1B4D, 0x330B1B4D, Shader.TileMode.CLAMP));
        cv.drawRoundRect(box, 24 * d, 24 * d, p);
        return out;
    }
}
