# Screenshots

วางไฟล์ภาพ preview หน้าโปรแกรมในโฟลเดอร์นี้ ชื่อไฟล์ตามที่ README หลักอ้างอิง:

| ไฟล์ | หน้าจอ | คำแนะนำ |
|------|--------|---------|
| `map.png` | EV Owner — แผนที่ค้นหาสถานี (color-coded markers) | ถ่ายหน้าแผนที่ที่มี marker หลายสถานะ |
| `session.png` | EV Owner — ติดตาม charging session real-time | ถ่ายหน้าที่แสดง %, kWh, เวลา, ค่าใช้จ่าย |
| `dashboard.png` | Operator — network overview dashboard | ถ่ายหน้า dashboard ที่เห็นสถานะหัวชาร์จหลายตัว |

## วิธีถ่าย

1. รัน dev server: `pnpm dev`
2. เปิด web app ที่ `http://localhost:5173` (หรือ port ที่ Vite แจ้ง)
3. แคปหน้าจอแต่ละหน้า แล้วบันทึกชื่อตามตารางข้างบน
4. แนะนำขนาด ~1280px กว้าง, format PNG, crop เฉพาะส่วนเนื้อหา

> เคล็ดลับ: ถ้ายังไม่มีข้อมูลจริง ใช้ OCPP simulator (`OCPP_SIMULATOR_ENABLED=true` ใน `.env`) เพื่อจำลองสถานะหัวชาร์จก่อนแคป
