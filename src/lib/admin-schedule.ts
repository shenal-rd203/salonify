import { AvailabilityInputError, validateDate } from "./availability";

const TIME_HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function wallMsAt(utcMs: number, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(utcMs)
      .map((p) => [p.type, p.value]),
  );
  return Date.parse(
    `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00.000Z`,
  );
}

export function localDateTimeToUtc(
  date: string,
  timeHHMM: string,
  timeZone: string,
): Date {
  validateDate(date);
  if (!TIME_HHMM.test(timeHHMM)) {
    throw new AvailabilityInputError("Time must be in HH:MM format");
  }
  const targetWallMs = Date.parse(`${date}T${timeHHMM}:00.000Z`);
  let guess = targetWallMs;
  for (let i = 0; i < 3; i++) {
    const diff = targetWallMs - wallMsAt(guess, timeZone);
    if (diff === 0) break;
    guess += diff;
  }
  if (wallMsAt(guess, timeZone) !== targetWallMs) {
    throw new AvailabilityInputError(
      "That local time does not exist in the salon timezone",
    );
  }
  return new Date(guess);
}

export function addDaysToDateString(date: string, days: number): string {
  validateDate(date);
  const d = new Date(`${date}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function localDayUtcBounds(
  date: string,
  timeZone: string,
): { start: Date; end: Date } {
  const start = localDateTimeToUtc(date, "00:00", timeZone);
  const nextDate = addDaysToDateString(date, 1);
  const end = localDateTimeToUtc(nextDate, "00:00", timeZone);
  return { start, end };
}

export function computeStrikeDelta(
  prevStatus: string,
  nextStatus: string,
): -1 | 0 | 1 {
  if (prevStatus !== "NO_SHOW" && nextStatus === "NO_SHOW") return 1;
  if (prevStatus === "NO_SHOW" && nextStatus !== "NO_SHOW") return -1;
  return 0;
}

export function computeStatusTimestamps(
  nextStatus: string,
  existingActualStart: Date | null,
  now = new Date(),
): { actualStartTime?: Date; actualEndTime?: Date | null } {
  if (nextStatus === "IN_CHAIR") {
    return { actualStartTime: existingActualStart ?? now, actualEndTime: null };
  }
  if (nextStatus === "COMPLETED") {
    return {
      actualStartTime: existingActualStart ?? now,
      actualEndTime: now,
    };
  }
  if (nextStatus === "BOOKED") {
    return { actualEndTime: null };
  }
  return {};
}

export function validateDelayMinutes(value: unknown): 15 | 30 {
  if (value === 15 || value === 30) return value;
  throw new AvailabilityInputError("Delay must be 15 or 30 minutes");
}
