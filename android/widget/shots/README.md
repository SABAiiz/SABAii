# ภาพวิดเจ็ตจริง (ไม่ต้องมีมือถือ)

`WidgetShots.kt` วาด RemoteViews ตัวจริงของวิดเจ็ตด้วย Paparazzi (ตัววาดหน้าจอของ Android บนคอม) → `mockups/sabaii-widget-home.png` · `mockups/sabaii-widget-states.png`
ไม่ได้อยู่ในการ build ปกติ (`apply.mjs` ไม่คัดลอก) · ใช้เมื่อแก้หน้าตาวิดเจ็ต:

1. ในโปรเจกต์ที่ Bubblewrap สร้าง (`android/`): `app/build.gradle` บล็อก `plugins` เพิ่ม
   `id 'org.jetbrains.kotlin.android' version '2.3.0'` และ `id 'app.cash.paparazzi' version '2.0.0-alpha05.1'`
2. `settings.gradle` บนสุด: `pluginManagement { repositories { gradlePluginPortal(); google(); mavenCentral() } }`
3. `gradle.properties`: `kotlin.jvm.target.validation.mode=warning`
4. คัดลอก `WidgetShots.kt` ไป `app/src/test/java/app/sabaii/` แล้วรัน `./gradlew :app:recordPaparazziDebug`
   ภาพอยู่ที่ `app/src/test/snapshots/images/`
