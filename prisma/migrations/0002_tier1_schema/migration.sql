-- CreateEnum
CREATE TYPE "AppointmentSource" AS ENUM ('WEB', 'PHONE', 'WALK_IN', 'BLOCK');

-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('OWNER', 'RECEPTIONIST', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('BOOKING_CONFIRMATION', 'REMINDER_2H', 'SHOP_DELAY', 'BOOKING_RESCHEDULED', 'BOOKING_CANCELLED');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'MOCKED');

-- AlterTable shops
ALTER TABLE "shops"
  ADD COLUMN "maps_url" TEXT,
  ADD COLUMN "logo_url" TEXT,
  ADD COLUMN "time_zone" TEXT NOT NULL DEFAULT 'Asia/Colombo';

-- AlterTable shop_settings
ALTER TABLE "shop_settings"
  ADD COLUMN "cancel_cutoff_mins" INTEGER NOT NULL DEFAULT 60;

-- AlterTable staff
ALTER TABLE "staff"
  ADD COLUMN "avatar_url" TEXT,
  ADD COLUMN "display_order" INTEGER NOT NULL DEFAULT 0;

-- AlterTable services
ALTER TABLE "services"
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable appointments
ALTER TABLE "appointments"
  ADD COLUMN "source" "AppointmentSource" NOT NULL DEFAULT 'WEB',
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "reminder_sent_at" TIMESTAMP(3);

-- AlterTable appointment_services
ALTER TABLE "appointment_services"
  ADD COLUMN "price_at_booking" DECIMAL(10,2),
  ADD COLUMN "duration_at_booking" INTEGER;

-- AlterTable daily_staff_schedules
ALTER TABLE "daily_staff_schedules"
  ADD COLUMN "custom_hours" JSONB;

-- Safe multi-tenant migration for customers.shop_id
ALTER TABLE "customers" ADD COLUMN "shop_id" TEXT;

UPDATE "customers" c
SET "shop_id" = (
  SELECT a."shop_id" FROM "appointments" a
  WHERE a."customer_id" = c."id"
  ORDER BY a."created_at" DESC
  LIMIT 1
)
WHERE c."shop_id" IS NULL;

UPDATE "customers"
SET "shop_id" = (SELECT "id" FROM "shops" ORDER BY "created_at" ASC LIMIT 1)
WHERE "shop_id" IS NULL AND EXISTS (SELECT 1 FROM "shops");

DELETE FROM "customers" WHERE "shop_id" IS NULL;

ALTER TABLE "customers" ALTER COLUMN "shop_id" SET NOT NULL;

ALTER TABLE "customers" DROP CONSTRAINT IF EXISTS "customers_phone_number_key";
DROP INDEX IF EXISTS "customers_phone_number_key";

-- CreateTable admin_users
CREATE TABLE "admin_users" (
    "id" TEXT NOT NULL,
    "shop_id" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL DEFAULT 'OWNER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable admin_sessions
CREATE TABLE "admin_sessions" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "admin_user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable notification_logs
CREATE TABLE "notification_logs" (
    "id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "appointment_id" TEXT,
    "type" "NotificationType" NOT NULL,
    "recipient_phone" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "provider_message_id" TEXT,
    "payload" JSONB,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "staff_shop_id_display_order_idx" ON "staff"("shop_id", "display_order");
CREATE INDEX "services_shop_id_is_active_idx" ON "services"("shop_id", "is_active");
CREATE INDEX "staff_services_service_id_idx" ON "staff_services"("service_id");
CREATE UNIQUE INDEX "customers_shop_id_phone_number_key" ON "customers"("shop_id", "phone_number");
CREATE INDEX "customers_shop_id_phone_number_idx" ON "customers"("shop_id", "phone_number");
CREATE INDEX "appointments_customer_id_idx" ON "appointments"("customer_id");
CREATE INDEX "appointments_status_reminder_sent_at_start_time_idx" ON "appointments"("status", "reminder_sent_at", "start_time");
CREATE INDEX "appointment_services_service_id_idx" ON "appointment_services"("service_id");
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");
CREATE INDEX "admin_users_shop_id_idx" ON "admin_users"("shop_id");
CREATE UNIQUE INDEX "admin_sessions_token_hash_key" ON "admin_sessions"("token_hash");
CREATE INDEX "admin_sessions_admin_user_id_idx" ON "admin_sessions"("admin_user_id");
CREATE INDEX "admin_sessions_expires_at_idx" ON "admin_sessions"("expires_at");
CREATE INDEX "notification_logs_shop_id_created_at_idx" ON "notification_logs"("shop_id", "created_at");
CREATE INDEX "notification_logs_appointment_id_idx" ON "notification_logs"("appointment_id");

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
