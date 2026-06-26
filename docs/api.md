# API Specification

- **Style**: REST + OpenAPI (+ WebSocket สำหรับ real-time)
- **Base URL**: `/api/v1`
- **Auth**: JWT Bearer (access token 15m + refresh token หมุนเวียน 7d)

## Conventions (ใช้ทุก unit)

ทุก response ใช้ envelope เดียวกัน:

```json
{
  "data": {},
  "error": null,
  "meta": { "requestId": "uuid", "timestamp": "ISO" }
}
```

- **Pagination** — `?page=1&pageSize=20` → `meta.pagination: { page, pageSize, total, totalPages }`
- **Filtering/Sorting** — `?filter[field]=value&sort=field,-otherField`
- **Rate limit** — per-IP + per-user (login เข้มกว่า); header `X-RateLimit-*`
- **Versioning** — prefix path `/api/v1`
- **Auth header** — `Authorization: Bearer <accessToken>`
- **Correlation** — ทุก response มี `meta.requestId`; รับ `X-Request-Id` ถ้ามี

## Error Format

```json
{
  "data": null,
  "error": { "code": "AUTH_INVALID_CREDENTIALS", "message": "อีเมลหรือรหัสผ่านไม่ถูกต้อง", "details": [] },
  "meta": { "requestId": "uuid", "timestamp": "ISO" }
}
```

HTTP status สอดคล้องกับ error: `400` validation, `401` auth, `403` forbidden/scope, `404`, `409` conflict, `429` rate limit, `500`

## Auth Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/auth/register` | public | สมัครบัญชี → `{ userId, verificationSent }` (US-001) |
| POST | `/api/v1/auth/login` | public | เข้าสู่ระบบ → `{ accessToken, refreshToken, expiresIn, roles }` (US-001) |
| POST | `/api/v1/auth/refresh` | refresh token | ออก token ชุดใหม่ (rotation) |
| POST | `/api/v1/auth/logout` | Bearer | revoke refresh token |
| GET | `/api/v1/auth/me` | Bearer | ข้อมูลผู้ใช้ + roles + stationScope (US-002) |

### ตัวอย่าง — POST /api/v1/auth/login

Request:
```json
{ "identifier": "user@example.com", "password": "P@ssw0rd!" }
```
Response 200:
```json
{ "data": { "accessToken": "jwt", "refreshToken": "jwt", "expiresIn": 900, "roles": ["EV_OWNER"] } }
```
Errors: `401 AUTH_INVALID_CREDENTIALS`, `429 AUTH_TOO_MANY_ATTEMPTS` (ล็อกหลัง 5 ครั้ง/15 นาที)

## Health Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | liveness → `200 { status: "ok" }` |
| GET | `/health/ready` | readiness (ตรวจ DB + Redis) → 200/503 |

## Shared Contracts สำหรับ domain units

- ทุก domain controller ใช้ `ResponseInterceptor`, `ZodValidationPipe`, `JwtAuthGuard`, `RolesGuard`
- ป้องกัน endpoint ด้วย `@Roles('EV_OWNER' | 'STATION_OPERATOR')` + policy ตรวจ station scope สำหรับ operator

## WebSocket (Real-time)

- เชื่อมต่อที่ `/ws` พร้อม `?token=<accessToken>` (auth ตอน handshake)
- subscribe rooms: `station:{id}`, `session:{id}`, `operator:{id}`
- ใช้สำหรับ: สถานะสถานีบนแผนที่ (US-006), ความคืบหน้า session (US-015), dashboard overview (US-023) — push < 5s
