# Requirements (MVP)

ขอบเขต MVP ครอบคลุมผู้ใช้ 2 กลุ่ม: **EV Owner** และ **Station Operator** รวม 23 user stories ใน 8 functional areas

> เลื่อนไปเฟสถัดไป: dynamic surge pricing, grid integration, OCPI roaming, subscription plans, advanced analytics, ระบบ alert/notification, Fleet Manager, Property Owner

## Personas

| Persona | Role | Goals |
|---------|------|-------|
| **EV Owner** | ผู้ขับรถ EV / ผู้ชำระเงิน | หาสถานีว่างใกล้สุด, จองล่วงหน้า, เริ่ม/หยุดชาร์จและชำระเงินในแอปเดียว |
| **Station Operator** | ผู้ดูแลสถานี/หัวชาร์จ | ลงทะเบียน/จัดการสถานี, monitor สุขภาพเครื่อง real-time |

## User Stories

### Area 1 — Account & Access
| ID | Story | Priority |
|----|-------|----------|
| US-001 | EV Owner สมัครและเข้าสู่ระบบ (verification, session token, rate limiting) | High |
| US-002 | Station Operator เข้าสู่ระบบพร้อม RBAC + station scope (403 หากเข้าสถานีที่ไม่ได้รับมอบหมาย) | High |

### Area 2 — Station & Charger Management
| ID | Story | Priority |
|----|-------|----------|
| US-003 | ลงทะเบียนสถานี (ชื่อ, พิกัด lat/long, เวลาทำการ) | High |
| US-004 | จัดการหัวชาร์จ (connector type AC/DC, กำลังไฟ, pricing tier, สถานะ) | High |
| US-005 | จัดกลุ่มสถานีตามโซน/เจ้าของ | Low |

### Area 3 — Real-time Discovery
| ID | Story | Priority |
|----|-------|----------|
| US-006 | ดูสถานีบนแผนที่พร้อมสถานะ color-coded (อัปเดต < 5s, โหลด < 3s) | High |
| US-007 | กรอง/เรียงสถานีตาม connector type, กำลังไฟ, ราคา, ระยะทาง | Medium |
| US-008 | ดูรายละเอียดสถานี (หัวว่าง, ราคาปัจจุบัน, เวลาทำการ) | High |

### Area 4 — Booking
| ID | Story | Priority |
|----|-------|----------|
| US-009 | จองหัวชาร์จล่วงหน้า (time slot 30 นาที–4 ชม., ล่วงหน้าไม่เกิน 24 ชม.) | High |
| US-010 | Grace period 15 นาที + auto-cancel + no-show fee | High |
| US-011 | Waitlist เมื่อสถานีเต็ม | Medium |
| US-012 | Anti-hoarding จำกัด active bookings ต่อผู้ใช้ | Medium |

### Area 5 — Charging Session
| ID | Story | Priority |
|----|-------|----------|
| US-013 | เริ่ม session ด้วย scan QR / Start ผ่าน OCPP | High |
| US-014 | เลือก charging mode (100% / ถึง X% / X นาที / X kWh) | Medium |
| US-015 | ติดตาม session real-time (%, kWh, เวลา, ค่าใช้จ่าย) | High |
| US-016 | หยุดชาร์จระยะไกลจากแอป | High |
| US-017 | Idle fee หลังชาร์จเสร็จแต่ไม่ย้ายรถ | Medium |

### Area 6 — Pricing (Static TOU)
| ID | Story | Priority |
|----|-------|----------|
| US-018 | คำนวณราคาตาม static TOU (base rate ตาม connector × TOU multiplier, คิดตามสัดส่วนเมื่อคาบเกี่ยวหลายช่วง) | High |
| US-019 | แสดงราคาชัดเจนก่อนเริ่มชาร์จ (บาท + หน่วย) | High |

### Area 7 — Payment & Billing
| ID | Story | Priority |
|----|-------|----------|
| US-020 | ชำระเงินอัตโนมัติเมื่อ session จบ ผ่าน third-party provider (tokenization, ไม่เก็บข้อมูลบัตรเอง) | High |
| US-021 | ออกใบเสร็จ/ใบแจ้งหนี้ (kWh, ระยะเวลา, อัตรา, idle fee, ยอดรวม) | Medium |
| US-022 | คืนเงินกรณีเครื่องขัดข้อง (คิดเฉพาะพลังงานที่จ่ายจริง) | Low |

### Area 8 — Operator Monitoring
| ID | Story | Priority |
|----|-------|----------|
| US-023 | Network overview real-time ของสถานีที่รับผิดชอบ (อัปเดต < 5s) | High |

## Acceptance Criteria Format

ทุก story เขียน acceptance criteria แบบ **EARS** (Easy Approach to Requirements Syntax) ด้วย pattern WHEN/IF/WHILE/WHERE + "the system SHALL ..." เพื่อให้ทดสอบได้ชัดเจน ตัวอย่าง:

> **US-010** — WHEN ถึงเวลาเริ่มจอง THEN the system SHALL เริ่มนับ grace period 15 นาที; IF ผู้ใช้ไม่เริ่ม session ภายใน grace period THEN the system SHALL ยกเลิกการจองอัตโนมัติและคิด no-show fee

## Non-Functional Requirements

- **Performance** — status update < 5s, map load < 3s, รองรับผู้ใช้พร้อมกันจำนวนมาก (เป้าหมายระยะยาว 100,000+)
- **Reliability** — uptime > 99.9%, zero loss payment transactions, รองรับ offline mode ชั่วคราว
- **Security** — HTTPS/TLS, payment PCI DSS (third-party provider), rate limiting & fraud detection, RBAC
- **Scalability** — scale 50 → 1,000+ สถานีโดยไม่แก้ architecture
- **Interoperability** — OCPP compliant
- **Usability** — mobile-first PWA (EV Owner), dashboard (Operator), ภาษาไทย + English
