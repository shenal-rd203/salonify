import test from "node:test";
import assert from "node:assert/strict";
import { getShopOperatingStatus, getWeeklyHoursSchedule } from "./shop-status";

const hours = {
  monday: [
    { open: "09:00", close: "13:00" },
    { open: "14:00", close: "19:30" },
  ],
  sunday: null,
};

// 2026-09-07 is a Monday. SLST is UTC+05:30.
test("reports open now during operating hours in Asia/Colombo", () => {
  // 10:30 SLST = 05:00 UTC
  const status = getShopOperatingStatus(
    hours,
    "Asia/Colombo",
    true,
    new Date("2026-09-07T05:00:00.000Z"),
  );
  assert.equal(status.isOpenNow, true);
  assert.equal(status.label, "Open now · Closes at 1:00 PM");
  assert.equal(status.todayHours, "9:00 AM – 1:00 PM, 2:00 PM – 7:30 PM");
});

test("reports closed with next opening during split lunch break", () => {
  // 13:30 SLST = 08:00 UTC
  const status = getShopOperatingStatus(
    hours,
    "Asia/Colombo",
    true,
    new Date("2026-09-07T08:00:00.000Z"),
  );
  assert.equal(status.isOpenNow, false);
  assert.equal(status.label, "Closed now · Opens at 2:00 PM");
});

test("reports closed after closing time and on closed weekdays", () => {
  // 20:00 SLST = 14:30 UTC
  const afterHours = getShopOperatingStatus(
    hours,
    "Asia/Colombo",
    true,
    new Date("2026-09-07T14:30:00.000Z"),
  );
  assert.equal(afterHours.isOpenNow, false);
  assert.equal(afterHours.label, "Closed now");

  // 2026-09-06 is a Sunday
  const sunday = getShopOperatingStatus(
    hours,
    "Asia/Colombo",
    true,
    new Date("2026-09-06T05:00:00.000Z"),
  );
  assert.equal(sunday.isOpenNow, false);
  assert.equal(sunday.label, "Closed now");
  assert.equal(sunday.todayHours, null);
});

test("reports paused when online booking is disabled", () => {
  const paused = getShopOperatingStatus(
    hours,
    "Asia/Colombo",
    false,
    new Date("2026-09-07T05:00:00.000Z"),
  );
  assert.equal(paused.isOpenNow, false);
  assert.equal(paused.label, "Online bookings paused");
  assert.equal(paused.todayHours, "9:00 AM – 1:00 PM, 2:00 PM – 7:30 PM");
});

test("builds ordered 7-day schedule with split shifts and isToday flag", () => {
  const weekly = getWeeklyHoursSchedule(
    hours,
    "Asia/Colombo",
    new Date("2026-09-07T05:00:00.000Z"), // Monday in SLST
  );
  assert.equal(weekly.length, 7);
  assert.equal(weekly[0].day, "monday");
  assert.equal(weekly[0].isToday, true);
  assert.equal(weekly[0].isOpen, true);
  assert.equal(weekly[0].hoursText, "9:00 AM – 1:00 PM, 2:00 PM – 7:30 PM");
  assert.equal(weekly[6].day, "sunday");
  assert.equal(weekly[6].isToday, false);
  assert.equal(weekly[6].isOpen, false);
  assert.equal(weekly[6].hoursText, "Closed");
});
