package app.sabaii;

import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

/** เปิดแอป (TWA) ตรงไปที่หน้าในเว็บ เช่น #/add/text · ใช้ LauncherActivity ที่ Bubblewrap สร้าง */
final class Links {
    private Links() {}

    static Intent open(Context c, String hash) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(WidgetApi.HOST + hash));
        i.setComponent(new ComponentName(c.getPackageName(), "app.sabaii.LauncherActivity"));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return i;
    }

    static PendingIntent openPending(Context c, int req, String hash) {
        return PendingIntent.getActivity(c, req, open(c, hash), PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    /** แตะวิดเจ็ตที่ยังไม่เชื่อม → LinkActivity สุ่มรหัสแล้วเปิดหน้าเชื่อมในแอป */
    static PendingIntent linkPending(Context c) {
        Intent i = new Intent(c, LinkActivity.class).setAction(LinkActivity.ACTION_START);
        return PendingIntent.getActivity(c, 900, i, PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    static PendingIntent broadcast(Context c, Class<?> cls, String action, int req, String extraId) {
        Intent i = new Intent(c, cls).setAction(action);
        if (extraId != null) i.putExtra("id", extraId);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    static int immutable() {
        return PendingIntent.FLAG_IMMUTABLE;
    }

    static int mutable() {
        return Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
    }

    /** หลังเชื่อม / ติ๊ก / จด: วาดวิดเจ็ตและแถบจอล็อกใหม่ */
    static void refreshAll(Context c) {
        TasksWidget.requestRefresh(c);
        QuickNote.refresh(c);
    }
}
