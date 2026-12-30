import test from "node:test";
import assert from "node:assert/strict";
import { canModifyAppointment } from "./booking-manage";

const now = new Date("2026-09-07T10:00:00.000Z");

test("allows modifying BOOKED appointment before and at exact cutoff boundary", () => {
  const before = canModifyAppointment(
    "BOOKED",
    new Date("2026-09-07T12:00:00.000Z"),
    60,
    now,
  );
  assert.equal(before.allowed, true);

  const exact = canModifyAppointment(
    "BOOKED",
    new Date("2026-09-07T11:00:00.000Z"),
    60,
    now,
  );
  assert.equal(exact.allowed, true);
});

test("blocks BOOKED appointment inside cutoff window", () => {
  const inside = canModifyAppointment(
    "BOOKED",
    new Date("2026-09-07T10:59:00.000Z"),
    60,
    now,
  );
  assert.equal(inside.allowed, false);
  if (!inside.allowed) assert.equal(inside.reason, "PAST_CUTOFF");
});

test("blocks non-BOOKED statuses regardless of time", () => {
  for (const status of ["IN_CHAIR", "COMPLETED", "NO_SHOW", "CANCELLED", "BLOCKED"]) {
    const check = canModifyAppointment(
      status,
      new Date("2026-09-08T10:00:00.000Z"),
      60,
      now,
    );
    assert.equal(check.allowed, false);
    if (!check.allowed) assert.equal(check.reason, "NOT_BOOKED");
  }
});
