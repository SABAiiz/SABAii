package app.sabaii;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

/** วิดเจ็ต "จดงาน" (2×2): กล่องมิ้นต์ = พิมพ์ · กล้อง = ถ่ายกระดาน · ไมค์ = พูด · เปิดหน้าเพิ่มงานเดียวกับในแอป (ไม่ต้องเชื่อมบัญชี) */
public class QuickAddWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        m.updateAppWidget(ids, build(c));
    }

    static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_add);
        v.setOnClickPendingIntent(R.id.q_text, Links.openPending(c, 110, "#/add/text"));
        v.setOnClickPendingIntent(R.id.q_camera, Links.openPending(c, 111, "#/add/camera"));
        v.setOnClickPendingIntent(R.id.q_voice, Links.openPending(c, 112, "#/add/voice"));
        return v;
    }
}
