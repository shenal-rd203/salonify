import { AvailabilityInputError, validateDate } from "./availability";

const SL_MOBILE_LOCAL = /^07\d{8}$/;
const SL_MOBILE_INTL = /^\+947\d{8}$/;
const ISO_MINUTE_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/;
const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(message: string): never {
  throw new AvailabilityInputError(message);
}

export function normalizeSriLankanMobile(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > 30 || /[^\d+\s()-]/.test(raw)) {
    fail(
      "Enter a valid Sri Lankan WhatsApp mobile number (e.g. 077 123 4567 or +94 77 123 4567)",
    );
  }
  let phone = raw.replace(/[\s()-]/g, "");
  if (SL_MOBILE_LOCAL.test(phone)) phone = "+94" + phone.slice(1);
  if (!SL_MOBILE_INTL.test(phone)) {
    fail(
      "Enter a valid Sri Lankan WhatsApp mobile number (e.g. 077 123 4567 or +94 77 123 4567)",
    );
  }
  return phone;
}

export function parseBooking(value: unknown) {
  if (!value || typeof value !== "object") fail("Invalid booking");
  const v = value as Record<string, unknown>;
  if (
    !Array.isArray(v.serviceIds) ||
    !v.serviceIds.length ||
    v.serviceIds.length > 20 ||
    v.serviceIds.some(
      (id) => typeof id !== "string" || !id || id.length > 100,
    ) ||
    new Set(v.serviceIds).size !== v.serviceIds.length
  ) {
    fail("Select valid, distinct services");
  }
  if (typeof v.staffId !== "string" || !v.staffId || v.staffId.length > 100) {
    fail("Choose a professional or Any available professional");
  }
  if (typeof v.date !== "string") fail("Choose a date");
  validateDate(v.date);
  if (
    typeof v.startTime !== "string" ||
    !ISO_MINUTE_UTC.test(v.startTime) ||
    !Number.isFinite(Date.parse(v.startTime))
  ) {
    fail("Choose a valid time");
  }
  const phone = normalizeSriLankanMobile(v.phone);
  if (typeof v.name !== "string") fail("Enter your name");
  const name = v.name.trim();
  if (!name) fail("Enter your name");
  if (name.length > 100) fail("Name must be 100 characters or fewer");
  let notes: string | null = null;
  if (v.notes !== undefined && v.notes !== null) {
    if (typeof v.notes !== "string") fail("Notes must be text");
    if (v.notes.length > 500) fail("Notes must be 500 characters or fewer");
    notes = v.notes.trim() || null;
  }
  if (typeof v.requestId !== "string" || !UUID_V4.test(v.requestId)) {
    fail("Invalid booking request");
  }
  return {
    serviceIds: v.serviceIds as string[],
    staffId: v.staffId,
    date: v.date,
    startTime: v.startTime,
    phone,
    name,
    notes,
    requestId: v.requestId,
  };
}

export function parseReschedule(value: unknown) {
  if (!value || typeof value !== "object") fail("Invalid reschedule request");
  const v = value as Record<string, unknown>;
  if (typeof v.date !== "string") fail("Choose a date");
  validateDate(v.date);
  if (
    typeof v.startTime !== "string" ||
    !ISO_MINUTE_UTC.test(v.startTime) ||
    !Number.isFinite(Date.parse(v.startTime))
  ) {
    fail("Choose a valid time");
  }
  let staffId: string | undefined;
  if (v.staffId !== undefined && v.staffId !== null) {
    if (typeof v.staffId !== "string" || !v.staffId || v.staffId.length > 100) {
      fail("Invalid professional selection");
    }
    staffId = v.staffId;
  }
  return {
    date: v.date,
    startTime: v.startTime,
    staffId,
  };
}
