import test from "node:test";
import assert from "node:assert/strict";
import { isWithinReminderWindow } from "./reminders";

const now = new Date("2026-09-07T10:00:00.000Z");

test("matches 2-hour reminder window boundaries [90m, 135m]", () => {
  assert.equal(
    isWithinReminderWindow(new Date(now.getTime() + 89 * 60_000), now),
    false,
  );
  assert.equal(
    isWithinReminderWindow(new Date(now.getTime() + 90 * 60_000), now),
    true,
  );
  assert.equal(
    isWithinReminderWindow(new Date(now.getTime() + 120 * 60_000), now),
    true,
  );
  assert.equal(
    isWithinReminderWindow(new Date(now.getTime() + 135 * 60_000), now),
    true,
  );
  assert.equal(
    isWithinReminderWindow(new Date(now.getTime() + 136 * 60_000), now),
    false,
  );
});
