package app.sabaii;

import android.app.PendingIntent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** ปุ่มในแผงตั้งค่าด่วน (ปัดลงจากขอบบน ใช้ได้จากจอล็อก): แตะ → ปลดล็อก → หน้าพิมพ์งาน */
public class QuickTile extends TileService {
    @Override
    public void onStartListening() {
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(Tile.STATE_INACTIVE);
        t.setLabel("จดงาน");
        if (Build.VERSION.SDK_INT >= 29) t.setSubtitle("SABAii");
        t.updateTile();
    }

    @Override
    public void onClick() {
        unlockAndRun(this::launch);
    }

    @SuppressWarnings("deprecation")
    @android.annotation.SuppressLint("StartActivityAndCollapseDeprecated") // Intent ใช้เฉพาะ Android 13 ลงไป · 14+ ใช้ PendingIntent
    private void launch() {
        if (Build.VERSION.SDK_INT >= 34) {
            PendingIntent p = Links.openPending(this, 130, "#/add/text");
            startActivityAndCollapse(p);
        } else {
            startActivityAndCollapse(Links.open(this, "#/add/text"));
        }
    }
}
