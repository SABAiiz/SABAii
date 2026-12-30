package app.sabaii;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

/** วิดเจ็ต "จดงาน" (2×2): กล่องมิ้นต์ = พิมพ์ · กล้อง = ถ่ายกระดาน · ไมค์ = พูด · เปิดหน้าเพิ่มงานเดียวกับในแอป (ไม่ต้องเชื่อมบัญชี) */
public class QuickAddWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) size(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle options) {
        size(c, m, id);
    }

    private static void size(Context c, AppWidgetManager m, int id) {
        android.os.Bundle o = m.getAppWidgetOptions(id);
        m.updateAppWidget(id, build(c, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)));
    }

    static RemoteViews build(Context c, int w, int h) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_add);
        v.setViewVisibility(R.id.w_name_type, h > 0 && h < 150 ? android.view.View.GONE : android.view.View.VISIBLE); // เล็กสุด: เหลือช่องพิมพ์
        v.setImageViewBitmap(R.id.q_camera_bg, Board.tile(c, ((w <= 0 ? 170 : w) - 8) / 2, ((h <= 0 ? 170 : h) - 8) * 10 / 25, false));
        v.setOnClickPendingIntent(R.id.q_text, Links.openPending(c, 110, "#/add/text"));
        v.setOnClickPendingIntent(R.id.q_camera, Links.openPending(c, 111, "#/add/camera"));
        v.setOnClickPendingIntent(R.id.q_voice, Links.openPending(c, 112, "#/add/voice"));
        return v;
    }
}
