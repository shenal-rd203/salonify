export type PrefetchedSlot = {
  startTime: string;
  endTime: string;
  staffIds: string[];
};

export type CachedSlotEntry = {
  slots: PrefetchedSlot[];
  fetchedAt: number;
};

export const SLOT_CACHE_TTL_MS = 45_000;
export const AVAILABILITY_BATCH_DAYS = 7;

const memoryStore = new Map<string, Record<string, CachedSlotEntry>>();
const inFlightPrefetches = new Map<string, Promise<void>>();

export function slotCacheKey(
  serviceIds: string[],
  targetStaffId: string,
  date: string,
): string {
  return `${[...serviceIds].sort().join(",")}|${targetStaffId}|${date}`;
}

function storageKey(slug: string): string {
  return `salonify:slots:${slug}`;
}

function pruneFresh(
  entries: Record<string, CachedSlotEntry>,
  nowMs: number,
): Record<string, CachedSlotEntry> {
  const out: Record<string, CachedSlotEntry> = {};
  for (const [k, v] of Object.entries(entries)) {
    if (v && typeof v.fetchedAt === "number" && nowMs - v.fetchedAt < SLOT_CACHE_TTL_MS) {
      out[k] = v;
    }
  }
  return out;
}

export function readPrefetchedSlots(slug: string): Record<string, CachedSlotEntry> {
  const nowMs = Date.now();
  const merged: Record<string, CachedSlotEntry> = {
    ...(memoryStore.get(slug) ?? {}),
  };

  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(storageKey(slug));
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, CachedSlotEntry>;
        if (parsed && typeof parsed === "object") {
          for (const [k, v] of Object.entries(parsed)) {
            if (
              v &&
              typeof v.fetchedAt === "number" &&
              Array.isArray(v.slots) &&
              (!merged[k] || v.fetchedAt > merged[k].fetchedAt)
            ) {
              merged[k] = v;
            }
          }
        }
      }
    } catch {
      // sessionStorage may be unavailable in private mode
    }
  }

  const fresh = pruneFresh(merged, nowMs);
  memoryStore.set(slug, fresh);
  return fresh;
}

export function writePrefetchedSlots(
  slug: string,
  updates: Record<string, CachedSlotEntry>,
): void {
  const nowMs = Date.now();
  const next = pruneFresh({ ...(memoryStore.get(slug) ?? {}), ...updates }, nowMs);
  memoryStore.set(slug, next);

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(storageKey(slug), JSON.stringify(next));
    } catch {
      // Ignore quota or privacy errors
    }
  }
}

export function clearPrefetchedSlotsByPrefix(slug: string, prefix: string): void {
  const current = memoryStore.get(slug) ?? {};
  const next: Record<string, CachedSlotEntry> = {};
  for (const [k, v] of Object.entries(current)) {
    if (!k.startsWith(prefix)) next[k] = v;
  }
  memoryStore.set(slug, next);

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(storageKey(slug), JSON.stringify(next));
    } catch {
      // Ignore quota or privacy errors
    }
  }
}

export function prefetchShopAvailability({
  slug,
  date,
  days = AVAILABILITY_BATCH_DAYS,
  serviceIds,
  staffId,
}: {
  slug: string;
  date: string;
  days?: number;
  serviceIds: string[];
  staffId: string;
}): void {
  if (typeof window === "undefined" || !serviceIds.length || !staffId || !date) {
    return;
  }

  const dayKey = slotCacheKey(serviceIds, staffId, date);
  const existing = readPrefetchedSlots(slug)[dayKey];
  if (existing && Date.now() - existing.fetchedAt < SLOT_CACHE_TTL_MS) {
    return;
  }

  const requestKey = `${slug}|${dayKey}|${days}`;
  if (inFlightPrefetches.has(requestKey)) return;

  const query = new URLSearchParams({
    date,
    days: String(days),
  });
  serviceIds.forEach((id) => query.append("serviceId", id));
  if (staffId !== "any") query.set("staffId", staffId);

  const promise = fetch(
    `/api/shops/${encodeURIComponent(slug)}/availability?${query}`,
    { cache: "no-store" },
  )
    .then(async (res) => {
      if (!res.ok) return;
      const data = (await res.json()) as {
        days?: Record<string, PrefetchedSlot[]>;
        slots?: PrefetchedSlot[];
      };
      const fetchedAt = Date.now();
      const updates: Record<string, CachedSlotEntry> = {};
      if (data.days) {
        for (const [d, daySlots] of Object.entries(data.days)) {
          updates[slotCacheKey(serviceIds, staffId, d)] = {
            slots: daySlots,
            fetchedAt,
          };
        }
      } else if (data.slots) {
        updates[dayKey] = { slots: data.slots, fetchedAt };
      }
      writePrefetchedSlots(slug, updates);
    })
    .catch(() => {
      // Background prefetch failures are silent; real step handles errors.
    })
    .finally(() => {
      inFlightPrefetches.delete(requestKey);
    });

  inFlightPrefetches.set(requestKey, promise);
}
