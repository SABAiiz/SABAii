# SABAii ALT

ALT เป็นสาขาทดลองของทีม SABAii เริ่มจากโค้ดของ `main` รุ่น **0.53.67** ที่ commit [`9d9a3a2`](https://github.com/SABAiiz/SABAii/commit/9d9a3a2f91aa574ba64cda3b81337672ee087822)

| ลิงก์ | ใช้ทำอะไร |
| --- | --- |
| **ลิงก์หลัก** · [SABAii](https://www.sabaii.app/app/) | แอปที่ผู้ใช้จริงเปิดใช้งาน จาก branch `main` |
| **ลิงก์รอง** · [SABAii ALT](https://sabaii-git-alt-sabaiiz.vercel.app/app/) | เปิดแอปจาก branch `alt` เพื่อลองงานของทีม |
| [Branch `alt`](https://github.com/SABAiiz/SABAii/tree/alt) | ดูโค้ดและสถานะล่าสุดของ ALT |

ถ้า Vercel ขอให้ล็อกอิน ให้ใช้บัญชีที่ทีม **sabaiiz** ให้สิทธิ์เข้าถึง Preview

## ลองงานก่อนส่งขึ้นตัวหลัก

1. สร้าง branch งานจาก `alt` แล้วเปิด Pull Request โดยเลือก **base: `alt`** ให้เพื่อนรีวิว
2. เมื่อรวมเข้า `alt` แล้ว เปิดลิงก์รองเพื่อลองบนมือถือและคอม จดผลทดสอบไว้ใน PR
3. เมื่อทีมตรวจเสร็จและอนุมัติให้ขึ้นตัวหลัก ค่อยเปิด PR โดยเลือก **base: `main`, compare: `alt`** แล้วตรวจรายการไฟล์ก่อน Merge

ALT ชุดนี้ใช้ backend เดียวกับแอปหลัก ให้ใช้บัญชีและห้องที่สร้างไว้ทดสอบ เพราะข้อมูลที่บันทึกผ่านระบบซิงก์จะอยู่ในฐานข้อมูลจริง
