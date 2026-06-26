# EV Charging Network

ระบบบริหารจัดการเครือข่ายสถานีชาร์จ EV แบบ real-time สำหรับผู้ให้บริการที่มีสถานีหลายจุดทั่ว กทม. และปริมณฑล — ครอบคลุมการค้นหาสถานีบนแผนที่, การจองล่วงหน้า, การจัดการรอบการชาร์จผ่าน OCPP, การคิดราคาแบบ Time-of-Use, การชำระเงิน และ dashboard สำหรับผู้ดูแลสถานี

> ออกแบบให้ scale จาก 50 ถึง 1,000+ สถานีโดยไม่ต้องแก้ architecture รองรับมาตรฐาน OCPP และพร้อมต่อยอด OCPI roaming / smart grid ในเฟสถัดไป

## Screenshots

> รูป preview หน้าโปรแกรม — วางไฟล์ไว้ที่ `docs/screenshots/` แล้วลิงก์จะแสดงอัตโนมัติ

| EV Owner — แผนที่ค้นหาสถานี | EV Owner — ติดตาม session |
|---|---|
| ![Station map](docs/screenshots/map.png) | ![Charging session](docs/screenshots/session.png) |

| Operator — Dashboard overview |
|---|
| ![Operator dashboard](docs/screenshots/dashboard.png) |

## Features

- **Station & Charger Management** — ลงทะเบียน/จัดการสถานีและหัวชาร์จ (AC/DC), จัดกลุ่มตามโซน
- **Real-time Discovery** — แผนที่สถานะ color-coded, filter/sort, รายละเอียดสถานี (อัปเดต < 5s)
- **Booking** — จองล่วงหน้า, grace period, auto-cancel, waitlist, anti-hoarding
- **Charging Session** — เริ่ม/หยุด/ติดตามแบบ real-time, charging mode, idle fee ผ่าน OCPP
- **Pricing** — คิดราคาตาม static TOU (peak/off-peak) แยกตาม connector type
- **Payment & Billing** — เรียกเก็บอัตโนมัติผ่าน third-party provider (PromptPay), ใบเสร็จ, refund
- **Operator Monitoring** — network overview สถานะสถานี/หัวชาร์จแบบ real-time

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React + Vite (PWA), Tailwind, MapLibre/Leaflet |
| Backend | NestJS (Node.js 20 LTS + TypeScript) |
| Database | PostgreSQL (+PostGIS) + Prisma (multiSchema) |
| Cache / Realtime | Redis (ElastiCache) + Socket.IO |
| Infrastructure | AWS ECS Fargate, RDS, S3 + CloudFront, CDK |
| Monorepo | pnpm workspaces + Turborepo |
| Testing | Vitest + Supertest + Testcontainers |

**Architecture**: Modular Monolith — NestJS module + Postgres schema ต่อ domain (data ownership), สื่อสารระหว่าง module ด้วย in-process domain events + transactional outbox

## Repository Structure

```
apps/
  api/          NestJS API (REST + WebSocket)
    src/
      foundation/   shared infra: config, prisma, auth, http, logger, redis, events, realtime, ocpp, payment
      {unit}/       domain modules: station, booking, charging, pricing, monitoring
  web/          React PWA (EV Owner + Operator)
packages/
  shared-types/ TypeScript types + Zod schemas ใช้ร่วม
prisma/         schema + migrations (multiSchema)
docs/           สถาปัตยกรรม, requirements, API, data model
```

โดเมน module import ได้เฉพาะ foundation (dependency ทางเดียว) และสื่อสารกันผ่าน domain events หรือ exported services เท่านั้น

## Getting Started

ต้องมี Node.js 20 LTS, pnpm และ Docker

```bash
# 1. ติดตั้ง dependencies
pnpm install

# 2. เตรียมไฟล์ environment
cp .env.example .env

# 3. ยก Postgres + Redis ด้วย Docker
docker compose up -d

# 4. รัน Prisma migrations
pnpm prisma migrate dev

# 5. รัน dev server (API + web)
pnpm dev
```

API จะอยู่ที่ `http://localhost:3000/api/v1` (REST) และ `/ws` (WebSocket)

## API Conventions

ทุก response ใช้ envelope เดียวกัน:

```json
{ "data": {}, "error": null, "meta": { "requestId": "uuid", "timestamp": "ISO" } }
```

- **Auth**: JWT Bearer (access 15m + refresh 7d rotation)
- **Authorization**: RBAC (`EV_OWNER`, `STATION_OPERATOR`) + operator→station scope
- **Validation**: Zod schemas
- **Versioning**: prefix `/api/v1`

ดูรายละเอียด endpoint ทั้งหมดได้ที่ [docs/api.md](docs/api.md)

## Documentation

| Document | Description |
|----------|-------------|
| [docs/architecture.md](docs/architecture.md) | สถาปัตยกรรมระบบ, โดเมน units และ dependencies |
| [docs/requirements.md](docs/requirements.md) | User stories และ acceptance criteria (MVP) |
| [docs/api.md](docs/api.md) | API contract และ conventions |
| [docs/data-model.md](docs/data-model.md) | Entities และ domain model หลัก |

## Project Status

Greenfield / MVP — เวอร์ชันแรกครอบคลุม EV Owner และ Station Operator ส่วน dynamic surge pricing, OCPI roaming, smart grid integration, subscription plans, Fleet Manager และ Property Owner เลื่อนไปเฟสถัดไป

## License

เผยแพร่ภายใต้ [MIT License](LICENSE)
