# Salonify Tier 1 Launch Checklist & Deployment Runbook

## 1. Environment Variables

Configure all required variables in Vercel (Production + Preview) and keep secrets out of git:

| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | Pooled Postgres connection string (Supabase transaction pooler, port 6543 or session pooler 5432) |
| `DIRECT_URL` | Yes | Direct Postgres connection string for `prisma migrate deploy` |
| `APP_BASE_URL` | Yes | Public origin without trailing slash (e.g. `https://salonify.lk`) used in WhatsApp `/manage/[token]` links |
| `CRON_SECRET` | Yes | Random 32+ char secret authorizing `GET/POST /api/cron/reminders` |
| `WHATSAPP_MODE` | Yes | `"mock"` during pilot testing or `"live"` once Meta WABA templates are approved |
| `WHATSAPP_PHONE_NUMBER_ID` | Live only | Meta WhatsApp Business Cloud API phone number ID |
| `WHATSAPP_ACCESS_TOKEN` | Live only | Permanent System User token with `whatsapp_business_messaging` permission |
| `UPSTASH_REDIS_REST_URL` | Recommended | Upstash Redis REST URL for distributed rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended | Upstash Redis REST token |
| `NEXT_PUBLIC_ONBOARD_WHATSAPP` | Optional | Your Salonify support WhatsApp number (digits only, e.g. `94771234567`) for landing page pilot CTA |

---

## 2. Meta WhatsApp Manager Utility Templates

Submit these **5 Utility templates** in **English (`en`)** in Meta WhatsApp Manager before switching `WHATSAPP_MODE="live"`. Parameter ordering MUST match `src/lib/whatsapp.ts`.

### 1. `booking_confirmation` (8 parameters)
```text
Hi {{1}}, your appointment at {{2}} is confirmed!
Services: {{3}}
Stylist: {{4}}
Time: {{5}}
Total: {{6}} (pay at salon)
Location: {{8}}
Manage or reschedule: {{7}}
```

### 2. `appointment_reminder_2h` (5 parameters)
```text
Reminder: Hi {{1}}, your appointment at {{2}} with {{3}} is coming up at {{4}}.
Need to reschedule or cancel? {{5}}
```

### 3. `shop_delay_alert` (5 parameters)
```text
Update from {{2}}: Hi {{1}}, we are running approximately {{3}} minutes behind schedule.
Your updated appointment time is {{4}}.
Manage booking: {{5}}
```

### 4. `booking_rescheduled` (5 parameters)
```text
Hi {{1}}, your appointment at {{2}} with {{3}} has been moved to {{4}}.
Manage booking: {{5}}
```

### 5. `booking_cancelled` (3 parameters)
```text
Hi {{1}}, your appointment at {{2}} on {{3}} has been cancelled. We hope to see you soon!
```

---

## 3. Production Deployment Steps

1. **Apply Database Migrations** (pointing to production `DATABASE_URL` / `DIRECT_URL`):
   ```sh
   npx prisma migrate deploy
   ```
2. **Deploy to Vercel:**
   - Connect repository to Vercel, configure all environment variables above.
   - `vercel.json` automatically registers the `*/10 * * * *` cron job targeting `/api/cron/reminders`.
   - Ensure Vercel attaches `Authorization: Bearer $CRON_SECRET` (set `CRON_SECRET` in Vercel project settings — Vercel sends it automatically for Cron Jobs).
3. **Verify Health Endpoint:**
   - Visit `https://<your-domain>/api/health` and confirm:
     ```json
     { "status": "ok", "db": "up", "whatsappMode": "live", "rateLimitBackend": "upstash" }
     ```
4. **Create First `SUPER_ADMIN` Account** (if not using `npm run seed`):
   - Run a one-off script inserting into `admin_users` with `role = 'SUPER_ADMIN'` and a `hashPassword(...)` value from `src/lib/password.ts`.
5. **Onboard First Pilot Salon (Under 3 Minutes):**
   - Sign in at `/admin/login` as `SUPER_ADMIN`.
   - Open `/superadmin/onboard`, enter the salon's price list (or paste JSON), owner email, and stylists.
   - Share `https://<your-domain>/<salon-slug>` for their Instagram bio & WhatsApp Business auto-reply, and share `/admin/login` credentials with the owner.
   - Run a real test booking end-to-end and verify `notification_logs` in Supabase.
