import test from "node:test";
import assert from "node:assert/strict";
import {
  computeStatusTimestamps,
  computeStrikeDelta,
  localDateTimeToUtc,
  localDayUtcBounds,
  validateDelayMinutes,
} from "./admin-schedule";

test("converts local date and time in Asia/Colombo to UTC", () => {
  const utc = localDateTimeToUtc("2026-09-07", "09:00", "Asia/Colombo");
  assert.equal(utc.toISOString(), "2026-09-07T03:30:00.000Z");

  const midnight = localDateTimeToUtc("2026-09-07", "00:00", "Asia/Colombo");
  assert.equal(midnight.toISOString(), "2026-09-06T18:30:00.000Z");
});

test("computes UTC bounds for a local day in Asia/Colombo", () => {
  const bounds = localDayUtcBounds("2026-09-07", "Asia/Colombo");
  assert.equal(bounds.start.toISOString(), "2026-09-06T18:30:00.000Z");
  assert.equal(bounds.end.toISOString(), "2026-09-07T18:30:00.000Z");
});

test("rejects invalid date/time inputs", () => {
  assert.throws(() => localDateTimeToUtc("2026-02-30", "09:00", "Asia/Colombo"));
  assert.throws(() => localDateTimeToUtc("2026-09-07", "24:00", "Asia/Colombo"));
  assert.throws(() => localDateTimeToUtc("2026-09-07", "9:00", "Asia/Colombo"));
});

test("computes no-show strike deltas accurately", () => {
  assert.equal(computeStrikeDelta("BOOKED", "NO_SHOW"), 1);
  assert.equal(computeStrikeDelta("IN_CHAIR", "NO_SHOW"), 1);
  assert.equal(computeStrikeDelta("NO_SHOW", "NO_SHOW"), 0);
  assert.equal(computeStrikeDelta("NO_SHOW", "BOOKED"), -1);
  assert.equal(computeStrikeDelta("NO_SHOW", "COMPLETED"), -1);
  assert.equal(computeStrikeDelta("BOOKED", "COMPLETED"), 0);
});

test("computes status timestamps and preserves existing actualStartTime", () => {
  const now = new Date("2026-09-07T05:00:00.000Z");
  const earlier = new Date("2026-09-07T04:30:00.000Z");

  assert.deepEqual(computeStatusTimestamps("IN_CHAIR", null, now), {
    actualStartTime: now,
    actualEndTime: null,
  });
  assert.deepEqual(computeStatusTimestamps("IN_CHAIR", earlier, now), {
    actualStartTime: earlier,
    actualEndTime: null,
  });
  assert.deepEqual(computeStatusTimestamps("COMPLETED", earlier, now), {
    actualStartTime: earlier,
    actualEndTime: now,
  });
  assert.deepEqual(computeStatusTimestamps("BOOKED", earlier, now), {
    actualEndTime: null,
  });
});

test("validates emergency delay minutes", () => {
  assert.equal(validateDelayMinutes(15), 15);
  assert.equal(validateDelayMinutes(30), 30);
  for (const bad of [0, 10, 45, 60, "15", null, undefined]) {
    assert.throws(() => validateDelayMinutes(bad));
  }
});
