"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getShopOperatingStatus,
  type ShopOperatingStatus,
} from "@/lib/shop-status";
import { localDate } from "@/lib/shop-time";
import {
  AVAILABILITY_BATCH_DAYS,
  clearPrefetchedSlotsByPrefix,
  readPrefetchedSlots,
  SLOT_CACHE_TTL_MS,
  slotCacheKey,
  writePrefetchedSlots,
} from "@/lib/slot-prefetch";

type Category = "GENTS" | "LADIES_UNISEX";
type Service = {
  id: string;
  name: string;
  price: number;
  durationMins: number;
  category: Category;
};
type Shop = {
  slug: string;
  name: string;
  address: string | null;
  mapsUrl: string | null;
  logoUrl: string | null;
  phone: string;
  timeZone: string;
  today: string;
  maxAdvanceDays: number;
  cancelCutoffMins: number;
  isOpen: boolean;
  operatingHours?: unknown;
  operatingStatus: ShopOperatingStatus;
  services: Service[];
  staff: { id: string; name: string; avatarUrl: string | null; serviceIds: string[] }[];
};
type Slot = { startTime: string; endTime: string; staffIds: string[] };
type Confirmation = {
  id: string;
  manageToken: string;
  staffName: string;
  startTime: string;
  total: string;
  notes: string | null;
};

const money = (n: number) =>
  `Rs. ${n.toLocaleString("en-LK", { maximumFractionDigits: 2 })}`;
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((n) => n[0] || "")
    .slice(0, 2)
    .join("")
    .toUpperCase() || "S";
const categories: { id: Category; label: string }[] = [
  { id: "GENTS", label: "Gents Services" },
  { id: "LADIES_UNISEX", label: "Ladies / Unisex Services" },
];
const steps = ["Services", "Professional", "Date & time", "Your details"];

export function BookingPageWithParams({ shop }: { shop: Shop }) {
  const searchParams = useSearchParams();
  const serviceId = searchParams.get("serviceId") ?? undefined;
  const staffId = searchParams.get("staffId") ?? undefined;
  return (
    <BookingPage
      key={`${serviceId ?? ""}:${staffId ?? ""}`}
      shop={shop}
      initialServiceId={serviceId}
      initialStaffId={staffId}
    />
  );
}

export default function BookingPage({
  shop,
  initialServiceId,
  initialStaffId,
}: {
  shop: Shop;
  initialServiceId?: string;
  initialStaffId?: string;
}) {
  const matchedService = initialServiceId
    ? shop.services.find((s) => s.id === initialServiceId) ?? null
    : null;
  const matchedStaff =
    !matchedService && initialStaffId
      ? shop.staff.find((s) => s.id === initialStaffId) ?? null
      : null;

  const initialEligibleForService = matchedService
    ? shop.staff.filter((s) => s.serviceIds.includes(matchedService.id))
    : [];
  const initialAutoStaff =
    matchedService && initialEligibleForService.length === 1
      ? initialEligibleForService[0]
      : null;
  const initialStaffFirstService = matchedStaff
    ? shop.services.find((s) => matchedStaff.serviceIds.includes(s.id)) ?? null
    : null;

  const initialCategory: Category =
    matchedService?.category ??
    initialStaffFirstService?.category ??
    (shop.services.some((s) => s.category === "GENTS") ? "GENTS" : "LADIES_UNISEX");

  const [step, setStep] = useState(() => {
    if (matchedService) return initialAutoStaff ? 2 : 1;
    return 0;
  });
  const [category, setCategory] = useState<Category>(initialCategory);
  const [ids, setIds] = useState<string[]>(() =>
    matchedService ? [matchedService.id] : [],
  );
  const [staffId, setStaffId] = useState(() =>
    initialAutoStaff ? initialAutoStaff.id : "",
  );
  const [preferredStaffId, setPreferredStaffId] = useState(() =>
    matchedStaff ? matchedStaff.id : "",
  );
  const [liveStatus, setLiveStatus] = useState(shop.operatingStatus);
  const [liveToday, setLiveToday] = useState(shop.today);
  const [date, setDate] = useState(shop.today);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [slotCache, setSlotCache] = useState<
    Record<string, { slots: Slot[]; fetchedAt: number }>
  >({});
  const [slotError, setSlotError] = useState<{ key: string; message: string } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const slotCacheRef = useRef<Record<string, { slots: Slot[]; fetchedAt: number }>>({});
  const inFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const dateRef = useRef(date);
  const slotRef = useRef(slot);

  useEffect(() => {
    dateRef.current = date;
  }, [date]);

  useEffect(() => {
    slotRef.current = slot;
  }, [slot]);

  // Refresh live Open/Closed status & today on mount (24h cached HTML may be from earlier).
  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      if (shop.operatingHours !== undefined) {
        setLiveStatus(
          getShopOperatingStatus(
            shop.operatingHours,
            shop.timeZone,
            shop.isOpen,
            now,
          ),
        );
      }
      const nextToday = localDate(now, shop.timeZone);
      setLiveToday(nextToday);
      if (nextToday !== dateRef.current && dateRef.current === shop.today && !slotRef.current) {
        setDate(nextToday);
      }
    };
    const timer = window.setTimeout(syncClock, 0);
    const interval = window.setInterval(syncClock, 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [shop.operatingHours, shop.timeZone, shop.isOpen, shop.today]);

  // Hydrate any slots prefetched from storefront hover/touch for instant Step 2.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const prefetched = readPrefetchedSlots(shop.slug);
      if (Object.keys(prefetched).length > 0) {
        slotCacheRef.current = { ...prefetched, ...slotCacheRef.current };
        setSlotCache((prev) => ({ ...prefetched, ...prev }));
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [shop.slug]);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const requestRef = useRef<{ fingerprint: string; id: string } | null>(null);
  const submitting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const selected = shop.services.filter((s) => ids.includes(s.id));
  const total = selected.reduce((n, s) => n + s.price, 0);
  const duration = selected.reduce((n, s) => n + s.durationMins, 0);
  const eligible = shop.staff.filter((s) =>
    ids.every((id) => s.serviceIds.includes(id)),
  );
  const autoStaff = ids.length > 0 && eligible.length === 1 ? eligible[0] : null;
  const effectiveStaffId = autoStaff ? autoStaff.id : staffId;
  const resolvedPrefetchStaffId = autoStaff
    ? autoStaff.id
    : preferredStaffId && eligible.some((s) => s.id === preferredStaffId)
      ? preferredStaffId
      : "";
  const dates = useMemo(
    () =>
      Array.from(
        { length: Math.min(shop.maxAdvanceDays, 365) + 1 },
        (_, i) => {
          const d = new Date(`${liveToday}T12:00:00Z`);
          d.setUTCDate(d.getUTCDate() + i);
          return d.toISOString().slice(0, 10);
        },
      ),
    [liveToday, shop.maxAdvanceDays],
  );
  const activeDayKey = effectiveStaffId
    ? slotCacheKey(ids, effectiveStaffId, date)
    : "";
  const cachedEntry = activeDayKey ? slotCache[activeDayKey] : undefined;
  const activeError =
    slotError && slotError.key === activeDayKey ? slotError.message : undefined;
  const loading = Boolean(effectiveStaffId && ids.length > 0) && !cachedEntry && !activeError;
  const activeSlots = cachedEntry ? cachedEntry.slots : [];

  const ensureAvailabilityLoaded = useCallback(
    (
      targetDate: string,
      serviceIds: string[],
      targetStaffId: string,
      opts?: { force?: boolean; silent?: boolean },
    ) => {
      if (!serviceIds.length || !targetStaffId) return;
      const dayKey = slotCacheKey(serviceIds, targetStaffId, targetDate);
      const existing = slotCacheRef.current[dayKey];
      const nowMs = Date.now();
      if (
        !opts?.force &&
        existing &&
        nowMs - existing.fetchedAt < SLOT_CACHE_TTL_MS
      ) {
        return;
      }

      const startIdx = dates.indexOf(targetDate);
      const batchDays =
        startIdx >= 0
          ? Math.max(1, Math.min(AVAILABILITY_BATCH_DAYS, dates.length - startIdx))
          : 1;
      const batchKey = `${dayKey}|${batchDays}`;
      if (!opts?.force && inFlightRef.current.has(batchKey)) return;

      const query = new URLSearchParams({
        date: targetDate,
        days: String(batchDays),
      });
      serviceIds.forEach((id) => query.append("serviceId", id));
      if (targetStaffId !== "any") query.set("staffId", targetStaffId);

      const promise = fetch(
        `/api/shops/${encodeURIComponent(shop.slug)}/availability?${query}`,
        { cache: "no-store" },
      )
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          return data as { days?: Record<string, Slot[]>; slots?: Slot[] };
        })
        .then((data) => {
          const fetchedAt = Date.now();
          const updates: Record<string, { slots: Slot[]; fetchedAt: number }> = {};
          if (data.days) {
            for (const [d, daySlots] of Object.entries(data.days)) {
              updates[slotCacheKey(serviceIds, targetStaffId, d)] = {
                slots: daySlots,
                fetchedAt,
              };
            }
          } else if (data.slots) {
            updates[dayKey] = {
              slots: data.slots,
              fetchedAt,
            };
          }
          slotCacheRef.current = { ...slotCacheRef.current, ...updates };
          writePrefetchedSlots(shop.slug, updates);
          setSlotCache((prev) => ({ ...prev, ...updates }));
          setSlotError((prev) => (prev?.key === dayKey ? null : prev));
        })
        .catch((e) => {
          if (!opts?.silent) {
            setSlotError({
              key: dayKey,
              message:
                e instanceof Error
                  ? e.message
                  : "Could not load times. Please retry.",
            });
          }
        })
        .finally(() => {
          inFlightRef.current.delete(batchKey);
        });

      inFlightRef.current.set(batchKey, promise);
    },
    [dates, shop.slug],
  );

  const time = (iso: string) =>
    new Intl.DateTimeFormat("en-LK", {
      timeZone: shop.timeZone,
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date(iso));
  const slotTime = (iso: string) =>
    new Intl.DateTimeFormat("en-LK", {
      timeZone: shop.timeZone,
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  const fullDate = (iso: string) =>
    new Intl.DateTimeFormat("en-LK", {
      timeZone: shop.timeZone,
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date(iso));

  useEffect(() => {
    heading.current?.focus();
  }, [step, confirmation]);

  // Eagerly prefetch 7-day slots on Step 0 when staff resolves automatically.
  useEffect(() => {
    if (step !== 0 || !ids.length || !resolvedPrefetchStaffId) return;
    const timer = window.setTimeout(() => {
      ensureAvailabilityLoaded(liveToday, ids, resolvedPrefetchStaffId, {
        silent: true,
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [step, ids, resolvedPrefetchStaffId, liveToday, ensureAvailabilityLoaded]);

  // Eagerly prefetch 7-day slots on Step 1 as soon as a stylist is picked.
  useEffect(() => {
    if (step !== 1 || !ids.length || !staffId) return;
    ensureAvailabilityLoaded(liveToday, ids, staffId, { silent: true });
  }, [step, ids, staffId, liveToday, ensureAvailabilityLoaded]);

  // Load slots for Step 2 (instant hit when prefetched or within 7-day batch).
  const refreshRef = useRef(refresh);
  useEffect(() => {
    if (step !== 2 || !ids.length || !effectiveStaffId) return;
    const isForcedRefresh = refresh !== refreshRef.current;
    refreshRef.current = refresh;
    if (isForcedRefresh) {
      const prefix = `${[...ids].sort().join(",")}|${effectiveStaffId}|`;
      const nextRef: Record<string, { slots: Slot[]; fetchedAt: number }> = {};
      for (const [k, v] of Object.entries(slotCacheRef.current)) {
        if (!k.startsWith(prefix)) nextRef[k] = v;
      }
      slotCacheRef.current = nextRef;
      clearPrefetchedSlotsByPrefix(shop.slug, prefix);
      setSlotCache(nextRef);
      setSlotError((prev) => (prev?.key.startsWith(prefix) ? null : prev));
    } else {
      const prefetched = readPrefetchedSlots(shop.slug);
      const dayKey = slotCacheKey(ids, effectiveStaffId, date);
      if (!slotCacheRef.current[dayKey] && prefetched[dayKey]) {
        slotCacheRef.current = { ...prefetched, ...slotCacheRef.current };
        window.setTimeout(() => {
          setSlotCache((prev) => ({ ...prefetched, ...prev }));
        }, 0);
        return;
      }
    }
    ensureAvailabilityLoaded(date, ids, effectiveStaffId, {
      force: isForcedRefresh,
    });
  }, [step, ids, effectiveStaffId, date, refresh, shop.slug, ensureAvailabilityLoaded]);

  function changeCategory(next: Category) {
    if (next === category) return;
    if (
      ids.length &&
      !window.confirm(
        "Switch category? Your selected services, professional and time will be cleared.",
      )
    ) {
      return;
    }
    setCategory(next);
    setIds([]);
    setStaffId("");
    setPreferredStaffId("");
    setSlot(null);
    setError("");
  }

  function toggle(id: string) {
    setIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    setStaffId("");
    setSlot(null);
    setError("");
  }

  function handleContinue() {
    setError("");
    setMobileSummaryOpen(false);
    if (step === 0) {
      if (autoStaff) {
        setStaffId(autoStaff.id);
        setStep(2);
      } else if (
        preferredStaffId &&
        eligible.some((s) => s.id === preferredStaffId)
      ) {
        setStaffId(preferredStaffId);
        setStep(2);
      } else {
        setStep(1);
      }
      return;
    }
    setStep(step + 1);
  }

  function handleBack() {
    setError("");
    setMobileSummaryOpen(false);
    if (step === 2 && autoStaff) {
      setStep(0);
      return;
    }
    if (step === 2 && preferredStaffId && staffId === preferredStaffId) {
      setStep(0);
      return;
    }
    setStep(step - 1);
  }

  async function book(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !slot) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    const body = {
      serviceIds: ids,
      staffId: effectiveStaffId,
      date,
      startTime: slot.startTime,
      phone,
      name,
      notes,
    };
    const fingerprint = JSON.stringify(body);
    if (requestRef.current?.fingerprint !== fingerprint) {
      requestRef.current = { fingerprint, id: crypto.randomUUID() };
    }
    try {
      const response = await fetch(
        `/api/shops/${encodeURIComponent(shop.slug)}/bookings`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, requestId: requestRef.current.id }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          setSlot(null);
          setRefresh((n) => n + 1);
          setStep(2);
        }
        throw new Error(data.error);
      }
      setConfirmation(data);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not confirm. Please retry.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const visibleStepLabel = autoStaff
    ? step === 0
      ? "STEP 1 OF 3"
      : step === 2
        ? "STEP 2 OF 3"
        : "STEP 3 OF 3"
    : `STEP ${step + 1} OF 4`;

  return (
    <div className="booking-shell">
      <header className="booking-header">
        <Link href={`/${shop.slug}`} className="brand-back-link">
          <span aria-hidden="true">←</span>
          <span className="brand-back-text">{shop.name}</span>
        </Link>
        <span
          className={`status-pill header-status-pill ${liveStatus.isOpenNow ? "open" : "closed"}`}
        >
          <span className="status-dot" aria-hidden="true" />
          {liveStatus.isOpenNow ? "Open" : "Closed"}
        </span>
      </header>
      <main className="booking-main booking-main-focused">

        {!shop.isOpen ? (
          <section className="booking-panel">
            <h2>Online booking is currently paused</h2>
            <p>
              Please call{" "}
              <a href={`tel:${shop.phone}`}>
                <strong>{shop.phone}</strong>
              </a>{" "}
              to arrange your appointment directly with the salon.
            </p>
          </section>
        ) : confirmation ? (
          <section className="booking-panel confirmation">
            <div className="success-mark">✓</div>
            <p className="eyebrow">YOU’RE ALL SET</p>
            <h2 ref={heading} tabIndex={-1}>
              Booking confirmed.
            </h2>
            <p>
              {fullDate(confirmation.startTime)} ·{" "}
              {time(confirmation.startTime)}
            </p>
            <p>With {confirmation.staffName}</p>
            <div className="summary-lines">
              {selected.map((s) => (
                <p key={s.id}>{s.name}</p>
              ))}
              {confirmation.notes && (
                <p className="confirmation-note">Note: {confirmation.notes}</p>
              )}
              <strong>
                {money(Number(confirmation.total))} · Pay cash at the salon
              </strong>
            </div>
            <p className="muted">Booking reference: {confirmation.id}</p>
            <a
              className="primary action-link"
              href={`/manage/${confirmation.manageToken}`}
            >
              Manage or reschedule appointment
            </a>
            {shop.mapsUrl && (
              <a
                className="secondary action-link"
                href={shop.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Directions on Google Maps ↗
              </a>
            )}
            <Link className="secondary action-link" href={`/${shop.slug}`}>
              Back to salon
            </Link>
            <p className="muted">
              Save your management link. You can reschedule or cancel online up
              to {shop.cancelCutoffMins} minutes before your appointment.
            </p>
          </section>
        ) : (
          <>
            <nav className="stepper" aria-label="Booking progress">
              {steps.map((label, i) => {
                if (autoStaff && i === 1) return null;
                const displayIndex = autoStaff && i > 1 ? i : i + 1;
                return (
                  <span
                    key={label}
                    className={
                      i === step ? "current" : i < step ? "complete" : ""
                    }
                    aria-current={i === step ? "step" : undefined}
                  >
                    <b>{i < step ? "✓" : displayIndex}</b>
                    <span>{label}</span>
                  </span>
                );
              })}
            </nav>
            <div className="booking-columns">
              <section className="booking-panel">
                {step > 0 && (
                  <button
                    className="back"
                    disabled={busy}
                    onClick={handleBack}
                  >
                    ← Back
                  </button>
                )}
                <p className="eyebrow">{visibleStepLabel}</p>
                <h2 ref={heading} tabIndex={-1}>
                  {
                    [
                      "What are we doing today?",
                      "Who would you like to see?",
                      "Make time for yourself.",
                      "One last thing.",
                    ][step]
                  }
                </h2>
                {error && (
                  <p className="notice" role="alert">
                    {error}
                  </p>
                )}
                {step === 0 && (
                  <>
                    <p className="muted">
                      Choose one or more services from the same category.
                    </p>
                    <div className="category-tabs">
                      {categories.map((c) => (
                        <button
                          key={c.id}
                          aria-pressed={category === c.id}
                          onClick={() => changeCategory(c.id)}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                    <div className="service-list">
                      {shop.services
                        .filter((s) => s.category === category)
                        .map((s) => (
                          <button
                            className={`service-card ${ids.includes(s.id) ? "selected" : ""}`}
                            key={s.id}
                            aria-pressed={ids.includes(s.id)}
                            onClick={() => toggle(s.id)}
                          >
                            <span>
                              <strong>{s.name}</strong>
                              <small>{s.durationMins} min</small>
                            </span>
                            <span className="service-price">
                              {money(s.price)}
                              <b>{ids.includes(s.id) ? "✓" : "+"}</b>
                            </span>
                          </button>
                        ))}
                    </div>
                    {!shop.services.some((s) => s.category === category) && (
                      <p>No services in this category yet.</p>
                    )}
                    {ids.length > 0 && !eligible.length && (
                      <p role="alert" className="notice">
                        No professional offers this combination. Please adjust
                        your services.
                      </p>
                    )}
                  </>
                )}
                {step === 1 && (
                  <>
                    <p className="muted">
                      Choose your professional, or let us find someone
                      available.
                    </p>
                    <div className="staff-list">
                      <button
                        className={`staff-card ${staffId === "any" ? "selected" : ""}`}
                        aria-pressed={staffId === "any"}
                        onClick={() => {
                          setStaffId("any");
                          setSlot(null);
                        }}
                      >
                        <span className="avatar">✧</span>
                        <span>
                          <strong>Any available professional</strong>
                          <small>More times to choose from</small>
                        </span>
                        <span>{staffId === "any" ? "●" : "○"}</span>
                      </button>
                      {eligible.map((s) => (
                        <button
                          key={s.id}
                          className={`staff-card ${staffId === s.id ? "selected" : ""}`}
                          aria-pressed={staffId === s.id}
                          onClick={() => {
                            setStaffId(s.id);
                            setSlot(null);
                          }}
                        >
                          <span className="avatar">
                            {s.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={s.avatarUrl} alt={s.name} />
                            ) : (
                              initials(s.name)
                            )}
                          </span>
                          <span>
                            <strong>{s.name}</strong>
                            <small>Available for your selected services</small>
                          </span>
                          <span>{staffId === s.id ? "●" : "○"}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {step === 2 && (
                  <>
                    <p className="muted">
                      {autoStaff ? `With ${autoStaff.name} · ` : ""}All times
                      are in {shop.timeZone.replaceAll("_", " ")}.
                    </p>
                    <div className="date-strip" aria-label="Choose a date">
                      {dates.map((d) => (
                        <button
                          key={d}
                          className={date === d ? "selected" : ""}
                          aria-pressed={date === d}
                          onClick={() => {
                            setDate(d);
                            setSlot(null);
                          }}
                        >
                          <small>
                            {new Date(`${d}T12:00Z`).toLocaleDateString("en", {
                              weekday: "short",
                              timeZone: "UTC",
                            })}
                          </small>
                          <strong>{d.slice(8)}</strong>
                          <small>
                            {new Date(`${d}T12:00Z`).toLocaleDateString("en", {
                              month: "short",
                              timeZone: "UTC",
                            })}
                          </small>
                        </button>
                      ))}
                    </div>
                    <div aria-live="polite" aria-busy={loading}>
                      {loading ? (
                        <div className="availability-loading">
                          <div className="time-grid-skeleton" aria-hidden="true">
                            {Array.from({ length: 6 }, (_, i) => (
                              <div key={i} className="skeleton-slot" />
                            ))}
                          </div>
                          <p className="muted availability-caption">
                            Finding available times…
                          </p>
                        </div>
                      ) : activeError ? (
                        <div className="empty-state">
                          <p>{activeError}</p>
                          <button
                            className="secondary"
                            onClick={() => setRefresh((n) => n + 1)}
                          >
                            Try again
                          </button>
                        </div>
                      ) : activeSlots.length ? (
                        <div className="time-grid">
                          {activeSlots.map((s) => (
                            <button
                              key={s.startTime}
                              className={
                                slot?.startTime === s.startTime
                                  ? "selected"
                                  : ""
                              }
                              aria-pressed={slot?.startTime === s.startTime}
                              onClick={() => setSlot(s)}
                            >
                              {slotTime(s.startTime)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="empty-state">
                          <strong>No available times on this day</strong>
                          <p>
                            Try another date
                            {effectiveStaffId !== "any" && !autoStaff
                              ? " or choose Any available professional."
                              : "."}
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                )}
                {step === 3 && (
                  <form id="booking-form" onSubmit={book}>
                    <p className="muted">Your appointment is almost ready.</p>
                    <fieldset disabled={busy}>
                      <label htmlFor="customer-name">
                        Your name <span>Required</span>
                      </label>
                      <input
                        id="customer-name"
                        autoComplete="name"
                        placeholder="e.g. Kasun Perera"
                        required
                        maxLength={100}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                      <label htmlFor="phone">
                        WhatsApp number <span>Required</span>
                      </label>
                      <input
                        id="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="077 123 4567"
                        required
                        maxLength={30}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                      <small className="muted">
                        Sri Lankan WhatsApp mobile number (+94 7X or 07X).
                      </small>
                      <label htmlFor="booking-notes">
                        Booking note <span>Optional</span>
                      </label>
                      <textarea
                        id="booking-notes"
                        rows={3}
                        maxLength={500}
                        placeholder="Any preferences or extra requests (optional)"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </fieldset>
                    <div className="payment-note">
                      <strong>Pay cash at the salon</strong>
                      <p>
                        No payment needed now. You can reschedule or cancel
                        online up to {shop.cancelCutoffMins} minutes before your
                        appointment.
                      </p>
                    </div>
                  </form>
                )}
              </section>
              <aside
                className={`booking-summary ${step === 3 ? "step-review" : ""}`}
              >
                <p className="eyebrow">YOUR APPOINTMENT</p>
                <h3>A moment, just for you.</h3>
                {selected.length ? (
                  selected.map((s) => (
                    <div className="summary-row" key={s.id}>
                      <span>
                        {s.name}
                        <small>{s.durationMins} min</small>
                      </span>
                      <span>{money(s.price)}</span>
                    </div>
                  ))
                ) : (
                  <p className="muted">
                    Your selected services will appear here.
                  </p>
                )}
                {effectiveStaffId && (
                  <p className="summary-detail">
                    With{" "}
                    {effectiveStaffId === "any"
                      ? "any available professional"
                      : shop.staff.find((s) => s.id === effectiveStaffId)?.name}
                  </p>
                )}
                {slot && (
                  <p className="summary-detail">
                    {fullDate(slot.startTime)}
                    <br />
                    {time(slot.startTime)}
                  </p>
                )}
                <div className="summary-total">
                  <span>
                    Total <small>{duration} min</small>
                  </span>
                  <strong>{money(total)}</strong>
                </div>
                <p className="muted">Cash payment at the salon</p>
              </aside>
            </div>
            {mobileSummaryOpen && step < 3 && (
              <div
                className="mobile-summary-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label="Appointment summary"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setMobileSummaryOpen(false);
                }}
              >
                <div className="mobile-summary-sheet">
                  <div className="booking-summary-head">
                    <div>
                      <p className="eyebrow">YOUR APPOINTMENT</p>
                      <h3>Summary</h3>
                    </div>
                    <button
                      type="button"
                      className="mobile-summary-close"
                      onClick={() => setMobileSummaryOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                  {selected.map((s) => (
                    <div className="summary-row" key={s.id}>
                      <span>
                        {s.name}
                        <small>{s.durationMins} min</small>
                      </span>
                      <span>{money(s.price)}</span>
                    </div>
                  ))}
                  {effectiveStaffId && (
                    <p className="summary-detail">
                      With{" "}
                      {effectiveStaffId === "any"
                        ? "any available professional"
                        : shop.staff.find((s) => s.id === effectiveStaffId)?.name}
                    </p>
                  )}
                  {slot && (
                    <p className="summary-detail">
                      {fullDate(slot.startTime)}
                      <br />
                      {time(slot.startTime)}
                    </p>
                  )}
                  <div className="summary-total">
                    <span>
                      Total <small>{duration} min</small>
                    </span>
                    <strong>{money(total)}</strong>
                  </div>
                </div>
              </div>
            )}
            <footer className="booking-bottom">
              {selected.length > 0 && step < 3 ? (
                <button
                  type="button"
                  className="summary-toggle-btn"
                  aria-expanded={mobileSummaryOpen}
                  onClick={() => setMobileSummaryOpen((open) => !open)}
                >
                  <strong>
                    {money(total)}
                    <span className="summary-caret" aria-hidden="true">
                      {mobileSummaryOpen ? "▾" : "▴"}
                    </span>
                  </strong>
                  <small>
                    {selected.length} service{selected.length !== 1 ? "s" : ""} ·{" "}
                    {duration} min
                  </small>
                </button>
              ) : (
                <div className="booking-bottom-static">
                  <strong>{money(total)}</strong>
                  <small>
                    {selected.length} service{selected.length !== 1 ? "s" : ""} ·{" "}
                    {duration} min
                  </small>
                </div>
              )}
              {step < 3 ? (
                <button
                  className="primary"
                  disabled={
                    step === 0
                      ? !ids.length || !eligible.length
                      : step === 1
                        ? !staffId
                        : !slot || loading
                  }
                  onClick={handleContinue}
                >
                  Continue <span>→</span>
                </button>
              ) : (
                <button
                  type="submit"
                  form="booking-form"
                  className="primary"
                  disabled={busy}
                >
                  {busy ? "Confirming…" : "Confirm booking"}
                </button>
              )}
            </footer>
          </>
        )}
        <p className="powered">
          Made simple with <strong>salonify</strong>
        </p>
      </main>
    </div>
  );
}
