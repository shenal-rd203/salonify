import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parseBooking, parseReschedule } from "./booking-input";

const input = {
  serviceIds: ["cut"],
  staffId: "any",
  date: "2026-09-07",
  startTime: "2026-09-07T03:30:00.000Z",
  phone: "077 123 4567",
  name: "  Nimal Perera  ",
  requestId: randomUUID(),
};

test("normalizes Sri Lankan mobile numbers, requires name, and trims optional notes", () => {
  const local = parseBooking(input);
  assert.equal(local.phone, "+94771234567");
  assert.equal(local.name, "Nimal Perera");
  assert.equal(local.notes, null);

  const intl = parseBooking({
    ...input,
    phone: "+94 71 987 6543",
    notes: "  Short fade on sides  ",
  });
  assert.equal(intl.phone, "+94719876543");
  assert.equal(intl.notes, "Short fade on sides");

  const emptyNote = parseBooking({ ...input, notes: "   " });
  assert.equal(emptyNote.notes, null);
});

test("rejects landline, foreign numbers, blank name, long notes, missing staff, duplicate services and impossible dates", () => {
  for (const patch of [
    { staffId: "" },
    { phone: "not a number" },
    { phone: "" },
    { phone: "0112345678" },
    { phone: "+15551234567" },
    { phone: "+94112345678" },
    { name: "" },
    { name: "   " },
    { name: undefined },
    { notes: "a".repeat(501) },
    { serviceIds: ["cut", "cut"] },
    { date: "2026-02-30" },
  ]) {
    assert.throws(() => parseBooking({ ...input, ...patch }));
  }
});

test("parses valid reschedule payloads and rejects invalid ones", () => {
  assert.deepEqual(
    parseReschedule({
      date: "2026-09-08",
      startTime: "2026-09-08T04:00:00.000Z",
    }),
    {
      date: "2026-09-08",
      startTime: "2026-09-08T04:00:00.000Z",
      staffId: undefined,
    },
  );
  assert.deepEqual(
    parseReschedule({
      date: "2026-09-08",
      startTime: "2026-09-08T04:00:00.000Z",
      staffId: "any",
    }),
    {
      date: "2026-09-08",
      startTime: "2026-09-08T04:00:00.000Z",
      staffId: "any",
    },
  );
  for (const bad of [
    null,
    { date: "2026-02-30", startTime: "2026-09-08T04:00:00.000Z" },
    { date: "2026-09-08", startTime: "invalid" },
    { date: "2026-09-08", startTime: "2026-09-08T04:00:00.000Z", staffId: "" },
  ]) {
    assert.throws(() => parseReschedule(bad));
  }
});
