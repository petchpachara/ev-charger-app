# Data Model

ใช้ PostgreSQL + Prisma (multiSchema) — แต่ละ unit เป็นเจ้าของ schema ของตัวเอง ทุกตารางมี base columns: `id` (uuid), `createdAt`, `updatedAt`

## Foundation

| Entity | Description |
|--------|-------------|
| User | บัญชีผู้ใช้ (EV Owner / Operator) |
| Role | บทบาท (`EV_OWNER`, `STATION_OPERATOR`) |
| UserRole | ความสัมพันธ์ user ↔ role |
| OperatorStation | scope ของ operator ต่อสถานีที่ดูแล |
| RefreshToken | refresh token สำหรับ JWT rotation |
| OutboxEvent | transactional outbox สำหรับ critical domain events |

## station-management

- **Aggregate**: Station (root) + Connector
- **Entities**: Station, Connector, Zone
- **Value Objects**: GeoLocation, OperatingHours, ConnectorSpec (type/kW)

## discovery (read model)

- **Aggregate**: StationView
- **Entities**: StationView, ConnectorAvailability
- **Value Objects**: SearchFilter, Distance, MapMarkerStatus

## booking

- **Aggregate**: Booking (root) + WaitlistEntry
- **Entities**: Booking, WaitlistEntry
- **Value Objects**: TimeSlot, GracePeriod, BookingStatus

## charging-session

- **Aggregate**: ChargingSession
- **Entities**: ChargingSession, MeterReading
- **Value Objects**: ChargingMode, EnergyDelivered (kWh), IdleDuration, SessionStatus

## pricing-payment

- **Aggregates**: Payment (root) + Invoice; PricingPlan (root)
- **Entities**: Payment, Invoice, PricingTier, TOUSchedule
- **Value Objects**: Money (THB), TOUWindow, PriceBreakdown, RefundRequest

## operator-monitoring

- **Aggregate**: MonitoringView (read model)
- **Entities**: MonitoringView
- **Value Objects**: ConnectorHealthStatus

## Domain Glossary

| Term | Definition |
|------|------------|
| Station | จุดให้บริการชาร์จที่มีหัวชาร์จหลายหัว |
| Connector | หัวชาร์จในสถานี (AC/DC) |
| OCPP | โปรโตคอลสื่อสารระหว่างระบบกับหัวชาร์จ (1.6 / 2.0.1) |
| TOU | อัตราค่าไฟตามช่วงเวลา (Time of Use) — peak/off-peak |
| Charging Session | รอบการชาร์จหนึ่งครั้งของผู้ใช้ |
| Idle Fee | ค่าปรับเมื่อชาร์จเสร็จแต่ไม่ย้ายรถ |
| Grace Period | เวลาผ่อนผันหลังถึงเวลาจอง (15 นาที) |
