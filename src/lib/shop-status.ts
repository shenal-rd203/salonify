const weekdays = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

type MinuteRange = { open: number; close: number };

function parseTime(value: unknown, closing: boolean): number | null {
  if (closing && value === "24:00") return 1440;
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return null;
  }
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}

function formatMinute(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

function parseWeekdayRanges(
  operatingHours: unknown,
  weekday: string,
): MinuteRange[] {
  if (!operatingHours || typeof operatingHours !== "object" || Array.isArray(operatingHours)) {
    return [];
  }
  const day = (operatingHours as Record<string, unknown>)[weekday];
  if (!Array.isArray(day)) return [];
  const ranges: MinuteRange[] = [];
  for (const raw of day) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const open = parseTime(item.open, false);
    const close = parseTime(item.close, true);
    if (open === null || close === null || close <= open) continue;
    ranges.push({ open, close });
  }
  return ranges.sort((a, b) => a.open - b.open);
}

export type ShopOperatingStatus = {
  isOpenNow: boolean;
  label: string;
  todayHours: string | null;
};

export function getShopOperatingStatus(
  operatingHours: unknown,
  timeZone: string,
  isBookingOpen: boolean,
  now = new Date(),
): ShopOperatingStatus {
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
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const localDate = `${parts.year}-${parts.month}-${parts.day}`;
  const weekday = weekdays[new Date(`${localDate}T00:00:00Z`).getUTCDay()];
  const minute = Number(parts.hour) * 60 + Number(parts.minute);

  const ranges = parseWeekdayRanges(operatingHours, weekday);
  const todayHours = ranges.length
    ? ranges
        .map((r) => `${formatMinute(r.open)} – ${formatMinute(r.close)}`)
        .join(", ")
    : null;

  if (!isBookingOpen) {
    return {
      isOpenNow: false,
      label: "Online bookings paused",
      todayHours,
    };
  }

  const active = ranges.find((r) => minute >= r.open && minute < r.close);
  if (active) {
    return {
      isOpenNow: true,
      label: `Open now · Closes at ${formatMinute(active.close)}`,
      todayHours,
    };
  }

  const next = ranges.find((r) => r.open > minute);
  if (next) {
    return {
      isOpenNow: false,
      label: `Closed now · Opens at ${formatMinute(next.open)}`,
      todayHours,
    };
  }

  return {
    isOpenNow: false,
    label: "Closed now",
    todayHours,
  };
}

export type DaySchedule = {
  day: string;
  label: string;
  isToday: boolean;
  isOpen: boolean;
  hoursText: string;
};

const ORDERED_WEEKDAYS = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
] as const;

export function getWeeklyHoursSchedule(
  operatingHours: unknown,
  timeZone: string,
  now = new Date(),
): DaySchedule[] {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const localDate = `${parts.year}-${parts.month}-${parts.day}`;
  const todayKey = weekdays[new Date(`${localDate}T00:00:00Z`).getUTCDay()];

  return ORDERED_WEEKDAYS.map(({ key, label }) => {
    const ranges = parseWeekdayRanges(operatingHours, key);
    const isOpen = ranges.length > 0;
    return {
      day: key,
      label,
      isToday: key === todayKey,
      isOpen,
      hoursText: isOpen
        ? ranges
            .map((r) => `${formatMinute(r.open)} – ${formatMinute(r.close)}`)
            .join(", ")
        : "Closed",
    };
  });
}
