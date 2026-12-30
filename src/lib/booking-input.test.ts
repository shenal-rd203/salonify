import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parseBooking } from "./booking-input";
const input = {
  serviceIds: ["cut"],
  staffId: "any",
  date: "2026-09-07",
  startTime: "2026-09-07T03:30:00.000Z",
  phone: "077 123 4567",
  requestId: randomUUID(),
};
test("normalizes local phone numbers and allows omitted names", () => {
  const result = parseBooking(input);
  assert.equal(result.phone, "+94771234567");
  assert.equal(result.name, null);
});
test("rejects missing staff, malformed phone, duplicate services and impossible dates", () => {
  for (const patch of [
    { staffId: "" },
    { phone: "not a number" },
    { phone: "" },
    { serviceIds: ["cut", "cut"] },
    { date: "2026-02-30" },
  ]) {
    assert.throws(() => parseBooking({ ...input, ...patch }));
  }
});
