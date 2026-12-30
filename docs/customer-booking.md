# Customer booking

`/{slug}` is the mobile-first black-and-white booking page.

## Flow

Services → Professional or Any → Date and time → Phone and optional name → Confirmation.

- Services are grouped into Gents Services and Ladies / Unisex Services. Multiple
  services must belong to one category and be offered by the same professional.
- Staff selection is required and starts empty. Only choosing Any allows automatic
  assignment. Switching category prompts before clearing dependent selections.
- Prices are displayed in Rs. (LKR). Payment is cash at the salon. The future staff
  dashboard will mark an appointment COMPLETED when service and payment are done.
- Phone is required; local Sri Lankan numbers are normalized to +94. International
  numbers require a country code. Name is optional; no login or OTP is required.
- The confirmation alert previews a WhatsApp message; no message is sent. The
  confirmation screen also keeps the private cancellation link visible.
- `/cancel/{token}` displays the appointment and requires an explicit cancellation
  button press. Cancellation has no time cutoff and is idempotent. Completed
  appointments retain their completed status; internal staff blocks cannot be cancelled here.

## Setup and verification

For an existing database, apply the additive update (no seed/reset required):

```sh
npx prisma db execute --file prisma/updates/customer-booking.sql --schema prisma/schema.prisma
npx prisma generate
```

Restart the dev server after regenerating Prisma. For new databases, the updated
Prisma schema and seed include the same fields. Existing services default to
Ladies / Unisex; the update classifies the two known demo gents services explicitly.
Assign categories to other existing services through Prisma Studio as needed.

```sh
npm test
npm run test:e2e
```

Browser tests require Chromium (`npx playwright install chromium`) and a configured
test database. They create a uniquely named salon and remove only their own fixtures.

## Booking API

`POST /api/shops/{slug}/bookings` accepts:

```json
{
  "serviceIds": ["service-id"],
  "staffId": "staff-id-or-any",
  "date": "2026-09-07",
  "startTime": "2026-09-07T03:30:00.000Z",
  "phone": "0771234567",
  "name": "",
  "requestId": "a-client-generated-UUID-v4"
}
```

Use literal `any` to request automatic assignment. Reuse the same requestId for
retries of the same booking. Success returns the appointment reference, actual
professional, UTC interval, total price, and private management token. Validation
errors return 400; unavailable times return 409. Keep management tokens private.

The server validates categories, qualifications, notice, opening hours and slots,
then snapshots the price. A short Read Committed transaction locks the salon row
before reading availability and inserting. Future staff/admin booking writes must
take the same lock. This serializes customer bookings per salon, suitable for the
current small-salon scale. WhatsApp alerts run after the transaction commits.
