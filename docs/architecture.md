# Architecture

## Overview

EV Charging Network เป็น **Modular Monolith** บน NestJS — แต่ละ domain เป็น module ของตัวเองพร้อม Postgres schema แยก (data ownership) deploy เป็นชุดเดียว แต่แตกออกเป็น service ภายหลังได้เมื่อจำเป็น โดยไม่ต้องแก้ architecture

หลักการสำคัญ:
- **Data ownership ต่อ unit** — แต่ละ module เป็นเจ้าของ schema ของตัวเอง ไม่ข้าม schema กันตรง ๆ
- **Dependency ทางเดียว** — domain module import foundation ได้ แต่ foundation ห้าม import domain
- **Inter-unit communication** — ผ่าน domain events (`[domain].[entity].[action]`) บน EventEmitter2 + transactional outbox สำหรับ critical events (payment, session)

## System Context

```
   ┌────────────┐     ┌─────────────┐
   │ EV Owner   │     │  Operator   │
   │ (PWA)      │     │ (Dashboard) │
   └─────┬──────┘     └──────┬──────┘
         │  HTTPS/WSS        │
         ▼                   ▼
   ┌───────────────────────────────────────┐
   │  ALB (TLS) → ECS Fargate: NestJS API   │
   │  ┌─────────────── foundation ────────┐ │
   │  │ Auth/RBAC · HttpLayer · EventBus  │ │
   │  │ Realtime · OCPP gw · Payment adpt │ │
   │  │ Prisma · Redis · Logger · Health  │ │
   │  └───────────────────────────────────┘ │
   │  domain units: station, booking, ...    │
   └───────┬──────────────┬─────────┬────────┘
           ▼              ▼         ▼
     RDS PostgreSQL  ElastiCache  External:
     (+PostGIS)        Redis      OCPP charge points (WS),
                                  Payment provider (REST)
```

## Domain Units

ระบบแบ่งเป็น 7 units ตาม bounded context พัฒนาตามลำดับ dependency

| Unit | Purpose | Stories |
|------|---------|---------|
| **foundation** | shared infrastructure: auth/RBAC, DB, real-time channel, OCPP gateway base, payment abstraction, event bus | infra (US-001, US-002) |
| **station-management** | เจ้าของข้อมูลสถานี/หัวชาร์จ, จัดกลุ่มโซน | US-003 – US-005 |
| **discovery** | ค้นหาสถานีบนแผนที่ real-time, filter/sort, รายละเอียด (read model) | US-006 – US-008 |
| **booking** | จองล่วงหน้า, grace period, auto-cancel, waitlist, anti-hoarding | US-009 – US-012 |
| **charging-session** | เริ่ม/หยุด/ติดตาม session, charging mode, idle fee ผ่าน OCPP | US-013 – US-017 |
| **pricing-payment** | คำนวณ static TOU, เรียกเก็บเงิน, ใบเสร็จ, refund | US-018 – US-022 |
| **operator-monitoring** | dashboard overview สถานะสถานี/หัวชาร์จแบบ real-time | US-023 |

## Dependencies & Context Map

```
foundation ──────────────► ทุก unit            (Shared Kernel)
station-management ──────► discovery            (Publisher/Subscriber)
station-management ──────► booking              (Customer/Supplier)
station-management ──────► charging-session     (Customer/Supplier)
station-management ──────► pricing-payment      (Customer/Supplier)
station-management ──────► operator-monitoring  (Publisher/Subscriber)
booking ─────────────────► charging-session     (Customer/Supplier)
booking ─────────────────► discovery            (Publisher/Subscriber)
charging-session ────────► pricing-payment      (Publisher/Subscriber)
charging-session ────────► discovery            (Publisher/Subscriber)
charging-session ────────► operator-monitoring  (Publisher/Subscriber)
```

## Domain Events (ตัวอย่าง)

| Publisher | Events |
|-----------|--------|
| station-management | `StationRegistered`, `ConnectorAdded`, `ConnectorStatusChanged` |
| booking | `ConnectorReserved`, `BookingCancelled`, `BookingExpired`, `WaitlistNotified`, `NoShowRecorded` |
| charging-session | `SessionStarted`, `SessionProgressUpdated`, `SessionEnded`, `IdleStarted`, `SessionInterrupted` |
| pricing-payment | `PriceCalculated`, `PaymentSucceeded`, `PaymentFailed`, `InvoiceIssued`, `RefundProcessed` |
| operator-monitoring | (read model — subscribe สถานะจาก station/charging) |

## Key Design Decisions

1. **Modular Monolith + Prisma multiSchema** — data ownership ชัดต่อ unit, deploy ชุดเดียว, แยกเป็น service ภายหลังได้
2. **Domain events + transactional outbox** — decouple units; critical events (payment/session) ส่งแบบ reliable ผ่าน outbox
3. **JWT + RBAC + operator-station scope** — แยกสิทธิ์ EV Owner / Operator และจำกัด operator เฉพาะสถานีที่ดูแล
4. **Socket.IO + Redis adapter** — real-time push < 5s และ scale ข้าม instance

## Non-Functional Targets

| Concern | Target |
|---------|--------|
| Status update latency | < 5s |
| Map load time | < 3s |
| Uptime | > 99.9% |
| Payment | PCI DSS (ผ่าน third-party provider, ไม่เก็บข้อมูลบัตรเอง) |
| Scalability | 50 → 1,000+ สถานีโดยไม่แก้ architecture |
| Interoperability | OCPP compliant (OCPI roaming เลื่อนไปเฟสหลัง) |
