import { AvailabilityInputError, validateDate } from "./availability";

export function parseBooking(value: unknown) {
  const fail = (message: string): never => {
    throw new AvailabilityInputError(message);
  };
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
  )
    fail("Select valid, distinct services");
  if (typeof v.staffId !== "string" || !v.staffId || v.staffId.length > 100)
    fail("Choose a professional or Any available professional");
  if (typeof v.date !== "string") fail("Choose a date");
  validateDate(v.date as string);
  if (
    typeof v.startTime !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/.test(v.startTime) ||
    !Number.isFinite(Date.parse(v.startTime))
  )
    fail("Choose a valid time");
  if (
    typeof v.phone !== "string" ||
    v.phone.length > 30 ||
    /[^\d+\s()-]/.test(v.phone)
  )
    fail("Enter a valid phone number");
  let phone = (v.phone as string).replace(/[\s()-]/g, "");
  if (/^0\d{9}$/.test(phone)) phone = "+94" + phone.slice(1);
  if (!/^\+[1-9]\d{7,14}$/.test(phone))
    fail(
      "Use a Sri Lankan number such as 0771234567, or include your country code",
    );
  if (
    v.name !== undefined &&
    (typeof v.name !== "string" || v.name.length > 100)
  )
    fail("Name must be 100 characters or fewer");
  if (
    typeof v.requestId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      v.requestId,
    )
  )
    fail("Invalid booking request");
  return {
    serviceIds: v.serviceIds as string[],
    staffId: v.staffId as string,
    date: v.date as string,
    startTime: v.startTime as string,
    phone,
    name: (v.name as string | undefined)?.trim() || null,
    requestId: v.requestId as string,
  };
}
