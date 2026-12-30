import type { ServiceCategory } from "@prisma/client";
import { AvailabilityInputError } from "./availability";

export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];
export type ShiftRange = { open: string; close: string };
export type OperatingHoursMap = Record<Weekday, ShiftRange[] | null>;

export const DEFAULT_SL_OPERATING_HOURS: OperatingHoursMap = {
  monday: [
    { open: "09:00", close: "13:00" },
    { open: "14:00", close: "19:30" },
  ],
  tuesday: [
    { open: "09:00", close: "13:00" },
    { open: "14:00", close: "19:30" },
  ],
  wednesday: [
    { open: "09:00", close: "13:00" },
    { open: "14:00", close: "19:30" },
  ],
  thursday: [
    { open: "09:00", close: "13:00" },
    { open: "14:00", close: "19:30" },
  ],
  friday: [
    { open: "09:00", close: "13:00" },
    { open: "14:00", close: "19:30" },
  ],
  saturday: [
    { open: "09:00", close: "13:00" },
    { open: "14:00", close: "18:30" },
  ],
  sunday: null,
};

const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "manage",
  "cancel",
  "superadmin",
  "_next",
  "login",
  "logout",
]);

const TIME_OPEN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(message: string): never {
  throw new AvailabilityInputError(message);
}

function parseIntInRange(
  value: unknown,
  label: string,
  min: number,
  max: number,
): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    fail(`${label} must be a whole number between ${min} and ${max}`);
  }
  return num;
}

function toMinutes(time: string, allow2400: boolean): number {
  if (allow2400 && time === "24:00") return 1440;
  if (!TIME_OPEN.test(time)) fail(`Invalid time "${time}" (expected HH:MM)`);
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function validateSafeUrl(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") fail(`${label} must be a valid URL`);
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) fail(`${label} must be 500 characters or fewer`);
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    fail(`${label} must be a valid http(s) URL`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    fail(`${label} must start with http:// or https://`);
  }
  return parsed.toString();
}

export function validateOptionalText(
  value: unknown,
  label: string,
  maxLength: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") fail(`${label} must be text`);
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    fail(`${label} must be ${maxLength} characters or fewer`);
  }
  return trimmed;
}

export function validateUrlList(
  value: unknown,
  label: string,
  maxItems = 8,
): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) fail(`${label} must be a list of URLs`);
  const urls: string[] = [];
  for (const item of value) {
    const validated = validateSafeUrl(item, label);
    if (validated) urls.push(validated);
  }
  const unique = Array.from(new Set(urls));
  if (unique.length > maxItems) {
    fail(`${label} can have at most ${maxItems} images`);
  }
  return unique;
}

export function validateSlug(value: unknown): string {
  if (typeof value !== "string") fail("Salon URL slug is required");
  const slug = value.trim().toLowerCase();
  if (slug.length < 2 || slug.length > 60 || !SLUG_PATTERN.test(slug)) {
    fail(
      "Slug must be 2–60 characters using lowercase letters, numbers, and hyphens",
    );
  }
  if (RESERVED_SLUGS.has(slug)) {
    fail(`"${slug}" is a reserved URL slug`);
  }
  return slug;
}

export function validateTimeZone(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    fail("Timezone is required");
  }
  const zone = value.trim();
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    fail(`Invalid IANA timezone "${zone}"`);
  }
  return zone;
}

export function validateOperatingHours(value: unknown): OperatingHoursMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("Operating hours must be an object keyed by weekday");
  }
  const obj = value as Record<string, unknown>;
  const result = {} as OperatingHoursMap;

  for (const day of WEEKDAYS) {
    const rawDay = obj[day];
    if (rawDay === null || rawDay === undefined) {
      result[day] = null;
      continue;
    }
    if (!Array.isArray(rawDay)) {
      fail(`Operating hours for ${day} must be a list of shifts or null`);
    }
    if (rawDay.length === 0) {
      result[day] = null;
      continue;
    }
    if (rawDay.length > 4) {
      fail(`Operating hours for ${day} can have at most 4 shifts`);
    }
    const shifts = rawDay
      .map((item) => {
        if (!item || typeof item !== "object") {
          fail(`Invalid shift for ${day}`);
        }
        const range = item as Record<string, unknown>;
        const open = typeof range.open === "string" ? range.open.trim() : "";
        const close = typeof range.close === "string" ? range.close.trim() : "";
        const openMins = toMinutes(open, false);
        const closeMins = toMinutes(close, true);
        if (closeMins <= openMins) {
          fail(`Shift closing time must be after opening time on ${day}`);
        }
        return { open, close, openMins, closeMins };
      })
      .sort((a, b) => a.openMins - b.openMins);

    for (let i = 1; i < shifts.length; i++) {
      if (shifts[i].openMins < shifts[i - 1].closeMins) {
        fail(`Operating hours overlap on ${day}`);
      }
    }

    result[day] = shifts.map(({ open, close }) => ({ open, close }));
  }

  return result;
}

function validateCategory(value: unknown): ServiceCategory {
  if (value === "GENTS" || value === "LADIES_UNISEX") return value;
  fail('Category must be "GENTS" or "LADIES_UNISEX"');
}

function validateStringIdList(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) fail(`${label} must be an array`);
  const ids = value.map((item) => {
    if (typeof item !== "string" || !item.trim()) {
      fail(`Invalid ID in ${label}`);
    }
    return item.trim();
  });
  return Array.from(new Set(ids));
}

export function parseShopSettingsUpdate(value: unknown) {
  if (!value || typeof value !== "object") fail("Invalid settings payload");
  const v = value as Record<string, unknown>;

  const name = typeof v.name === "string" ? v.name.trim() : "";
  if (!name || name.length > 100) fail("Salon name must be 1–100 characters");

  const phoneNumber =
    typeof v.phoneNumber === "string" ? v.phoneNumber.trim() : "";
  if (!phoneNumber || phoneNumber.length > 30) {
    fail("Phone number must be 1–30 characters");
  }

  const address =
    typeof v.address === "string" ? v.address.trim() || null : null;
  if (address && address.length > 250) {
    fail("Address must be 250 characters or fewer");
  }

  return {
    name,
    tagline: validateOptionalText(v.tagline, "Tagline", 80),
    about: validateOptionalText(v.about, "About salon", 1000),
    phoneNumber,
    address,
    mapsUrl: validateSafeUrl(v.mapsUrl, "Google Maps URL"),
    logoUrl: validateSafeUrl(v.logoUrl, "Logo URL"),
    galleryUrls: validateUrlList(v.galleryUrls, "Gallery photos", 8),
    timeZone: validateTimeZone(v.timeZone ?? "Asia/Colombo"),
    minNoticeHours: parseIntInRange(v.minNoticeHours, "Min notice hours", 0, 168),
    maxAdvanceDays: parseIntInRange(v.maxAdvanceDays, "Max advance days", 1, 365),
    bufferMins: parseIntInRange(v.bufferMins, "Buffer minutes", 0, 120),
    cancelCutoffMins: parseIntInRange(
      v.cancelCutoffMins,
      "Cancel cutoff minutes",
      0,
      1440,
    ),
    operatingHours: validateOperatingHours(v.operatingHours),
  };
}

export function parseStaffPayload(value: unknown) {
  if (!value || typeof value !== "object") fail("Invalid stylist payload");
  const v = value as Record<string, unknown>;

  const name = typeof v.name === "string" ? v.name.trim() : "";
  if (!name || name.length > 100) fail("Stylist name must be 1–100 characters");

  const displayOrder =
    v.displayOrder === undefined
      ? 0
      : parseIntInRange(v.displayOrder, "Display order", 0, 999);
  const isActive = v.isActive === undefined ? true : Boolean(v.isActive);
  const serviceIds =
    v.serviceIds === undefined
      ? undefined
      : validateStringIdList(v.serviceIds, "serviceIds");

  return {
    name,
    title: validateOptionalText(v.title, "Stylist title", 60),
    avatarUrl: validateSafeUrl(v.avatarUrl, "Avatar URL"),
    displayOrder,
    isActive,
    serviceIds,
  };
}

export function parseServicePayload(value: unknown) {
  if (!value || typeof value !== "object") fail("Invalid service payload");
  const v = value as Record<string, unknown>;

  const name = typeof v.name === "string" ? v.name.trim() : "";
  if (!name || name.length > 100) fail("Service name must be 1–100 characters");

  const category = validateCategory(v.category);
  const durationMins = parseIntInRange(v.durationMins, "Duration minutes", 5, 480);

  const price = typeof v.price === "number" ? v.price : Number(v.price);
  if (!Number.isFinite(price) || price < 0 || price > 10_000_000) {
    fail("Price must be between 0 and 10,000,000 LKR");
  }
  const roundedPrice = Math.round(price * 100) / 100;
  const isActive = v.isActive === undefined ? true : Boolean(v.isActive);
  const staffIds =
    v.staffIds === undefined
      ? undefined
      : validateStringIdList(v.staffIds, "staffIds");

  return {
    name,
    description: validateOptionalText(v.description, "Service description", 300),
    imageUrl: validateSafeUrl(v.imageUrl, "Service image URL"),
    category,
    durationMins,
    price: roundedPrice,
    isActive,
    staffIds,
  };
}

export function parseOnboardPayload(value: unknown) {
  if (!value || typeof value !== "object") fail("Invalid onboarding payload");
  const v = value as Record<string, unknown>;

  if (!v.shop || typeof v.shop !== "object") fail("Shop details are required");
  const shopRaw = v.shop as Record<string, unknown>;
  const shopName = typeof shopRaw.name === "string" ? shopRaw.name.trim() : "";
  if (!shopName || shopName.length > 100) {
    fail("Salon name must be 1–100 characters");
  }
  const shopPhone =
    typeof shopRaw.phoneNumber === "string" ? shopRaw.phoneNumber.trim() : "";
  if (!shopPhone || shopPhone.length > 30) {
    fail("Salon phone number must be 1–30 characters");
  }
  const address =
    typeof shopRaw.address === "string" ? shopRaw.address.trim() || null : null;
  if (address && address.length > 250) {
    fail("Address must be 250 characters or fewer");
  }

  const settingsRaw =
    v.settings && typeof v.settings === "object"
      ? (v.settings as Record<string, unknown>)
      : {};

  if (!v.owner || typeof v.owner !== "object") {
    fail("Owner account details are required");
  }
  const ownerRaw = v.owner as Record<string, unknown>;
  const ownerName =
    typeof ownerRaw.name === "string" ? ownerRaw.name.trim() : "";
  if (!ownerName || ownerName.length > 100) {
    fail("Owner name must be 1–100 characters");
  }
  const ownerEmail =
    typeof ownerRaw.email === "string"
      ? ownerRaw.email.trim().toLowerCase()
      : "";
  if (!ownerEmail || ownerEmail.length > 200 || !EMAIL_PATTERN.test(ownerEmail)) {
    fail("Enter a valid owner email address");
  }
  const ownerPassword =
    typeof ownerRaw.password === "string" ? ownerRaw.password : "";
  if (ownerPassword.length < 8 || ownerPassword.length > 200) {
    fail("Owner password must be at least 8 characters");
  }

  if (!Array.isArray(v.staff) || v.staff.length < 1 || v.staff.length > 30) {
    fail("Add between 1 and 30 stylists");
  }
  const seenStaff = new Set<string>();
  const staff = v.staff.map((item) => {
    if (!item || typeof item !== "object") fail("Invalid stylist entry");
    const s = item as Record<string, unknown>;
    const name = typeof s.name === "string" ? s.name.trim() : "";
    if (!name || name.length > 100) fail("Each stylist name must be 1–100 characters");
    const key = name.toLowerCase();
    if (seenStaff.has(key)) fail(`Duplicate stylist name "${name}"`);
    seenStaff.add(key);
    return {
      name,
      title: validateOptionalText(s.title, "Stylist title", 60) ?? null,
      avatarUrl: validateSafeUrl(s.avatarUrl, "Avatar URL"),
    };
  });

  if (
    !Array.isArray(v.services) ||
    v.services.length < 1 ||
    v.services.length > 100
  ) {
    fail("Add between 1 and 100 services");
  }
  const services = v.services.map((item) => {
    if (!item || typeof item !== "object") fail("Invalid service entry");
    const svc = item as Record<string, unknown>;
    const name = typeof svc.name === "string" ? svc.name.trim() : "";
    if (!name || name.length > 100) {
      fail("Each service name must be 1–100 characters");
    }
    const category = validateCategory(svc.category);
    const durationMins = parseIntInRange(
      svc.durationMins,
      `Duration for "${name}"`,
      5,
      480,
    );
    const price =
      typeof svc.price === "number" ? svc.price : Number(svc.price);
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) {
      fail(`Invalid price for "${name}"`);
    }
    const staffNames = Array.isArray(svc.staffNames)
      ? svc.staffNames
          .filter((n): n is string => typeof n === "string" && n.trim().length > 0)
          .map((n) => n.trim())
      : [];
    return {
      name,
      description:
        validateOptionalText(svc.description, `Description for "${name}"`, 300) ??
        null,
      imageUrl: validateSafeUrl(svc.imageUrl, `Image URL for "${name}"`),
      category,
      durationMins,
      price: Math.round(price * 100) / 100,
      staffNames,
    };
  });

  return {
    shop: {
      slug: validateSlug(shopRaw.slug),
      name: shopName,
      tagline: validateOptionalText(shopRaw.tagline, "Tagline", 80) ?? null,
      about: validateOptionalText(shopRaw.about, "About salon", 1000) ?? null,
      phoneNumber: shopPhone,
      address,
      mapsUrl: validateSafeUrl(shopRaw.mapsUrl, "Google Maps URL"),
      logoUrl: validateSafeUrl(shopRaw.logoUrl, "Logo URL"),
      galleryUrls:
        validateUrlList(shopRaw.galleryUrls, "Gallery photos", 8) ?? [],
      timeZone: validateTimeZone(shopRaw.timeZone ?? "Asia/Colombo"),
    },
    settings: {
      minNoticeHours:
        settingsRaw.minNoticeHours === undefined
          ? 1
          : parseIntInRange(settingsRaw.minNoticeHours, "Min notice hours", 0, 168),
      maxAdvanceDays:
        settingsRaw.maxAdvanceDays === undefined
          ? 14
          : parseIntInRange(settingsRaw.maxAdvanceDays, "Max advance days", 1, 365),
      bufferMins:
        settingsRaw.bufferMins === undefined
          ? 10
          : parseIntInRange(settingsRaw.bufferMins, "Buffer minutes", 0, 120),
      cancelCutoffMins:
        settingsRaw.cancelCutoffMins === undefined
          ? 60
          : parseIntInRange(
              settingsRaw.cancelCutoffMins,
              "Cancel cutoff minutes",
              0,
              1440,
            ),
      operatingHours:
        settingsRaw.operatingHours === undefined
          ? DEFAULT_SL_OPERATING_HOURS
          : validateOperatingHours(settingsRaw.operatingHours),
    },
    owner: {
      name: ownerName,
      email: ownerEmail,
      password: ownerPassword,
    },
    staff,
    services,
  };
}
