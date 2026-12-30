# Customer booking

`/{slug}` is the mobile-first black-and-white booking storefront for a salon.

## Flow

Services → Professional (auto-skipped when only 1 stylist qualifies) → Date and time → Name, Sri Lankan WhatsApp number, and optional booking note → Inline confirmation.

- Header displays salon logo (or monogram), live open/closed status pill, today's hours, address, clickable `tel:` link, and optional Google Maps pin (`mapsUrl`).
- Services are grouped into **Gents Services** and **Ladies / Unisex Services**. Only active services (`isActive: true`) are shown. Multiple services must belong to one category and be offered by the same professional.
- When only one active stylist qualifies for the selected services, the Professional step is skipped automatically. When multiple qualify, clients can choose `[Any available professional]` or a specific stylist.
- Prices are displayed in Rs. (LKR). Payment is cash at the salon.
- **Strict Checkout:** Name is required, WhatsApp number must be a valid Sri Lankan mobile number (`07X` or `+94 7X`, normalized to `+947XXXXXXXX`), and booking note is optional (up to 500 characters). No login or OTP is required.
- Confirmation renders inline (no native alert popup) with a link to `/manage/{token}` and Google Maps directions if configured.
- `/manage/{token}` supports passwordless **Reschedule** and **Cancel**, enforced by `ShopSettings.cancelCutoffMins` (default 60 mins). Within the cutoff window, online changes are disabled and the client is prompted to call the salon directly. Only `BOOKED` appointments can be modified or cancelled online; `/cancel/{token}` redirects to `/manage/{token}`.

## Setup and verification

Migrations are managed with Prisma Migrate (`prisma/migrations/`):

```sh
npx prisma migrate deploy
npx prisma generate
npm run seed
npm test
npm run test:e2e
```

Browser tests require Chromium (`npx playwright install chromium`) and a configured
test database. They create a uniquely named salon and remove only their own fixtures.

## Booking & Manage APIs

`POST /api/shops/{slug}/bookings` accepts:

```json
{
  "serviceIds": ["service-id"],
  "staffId": "staff-id-or-any",
  "date": "2026-09-07",
  "startTime": "2026-09-07T03:30:00.000Z",
  "phone": "0771234567",
  "name": "Kasun Perera",
  "notes": "Short fade on sides",
  "requestId": "a-client-generated-UUID-v4"
}
```

Use literal `any` to request automatic assignment. Reuse the same `requestId` for
retries of the same booking. Success returns the appointment reference, actual
professional, UTC interval, total price, optional note, and private management token.
Validation errors return `400`; unavailable times return `409`.

- `GET /api/bookings/manage/{token}/availability?date=YYYY-MM-DD&staffId=...` — live reschedule slots excluding the current appointment.
- `POST /api/bookings/manage/{token}/reschedule` — atomic reschedule under the same salon-row `FOR UPDATE` lock (resets `reminderSentAt`).
- `POST /api/bookings/cancel/{token}` — idempotent cancel for `BOOKED` appointments before `cancelCutoffMins`.

All booking and reschedule writes serialize per salon via `SELECT id FROM shops ... FOR UPDATE`.
