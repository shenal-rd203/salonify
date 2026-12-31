"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ModifyCheck } from "@/lib/booking-manage";

const SLOT_CACHE_TTL_MS = 45_000;
const AVAILABILITY_BATCH_DAYS = 7;

type Slot = { startTime: string; endTime: string; staffIds: string[] };

type ManageProps = {
  token: string;
  appointment: {
    id: string;
    status: string;
    startTime: string;
    staffId: string;
    staffName: string;
    clientName: string | null;
    notes: string | null;
    totalPrice: number | null;
    services: { id: string; name: string; durationMins: number }[];
  };
  shop: {
    slug: string;
    name: string;
    phoneNumber: string;
    address: string | null;
    mapsUrl: string | null;
    timeZone: string;
    today: string;
    maxAdvanceDays: number;
    cutoffMins: number;
  };
  eligibleStaff: { id: string; name: string }[];
  initialModify: ModifyCheck;
};

export default function ManageClient({
  token,
  appointment,
  shop,
  eligibleStaff,
  initialModify,
}: ManageProps) {
  const [status, setStatus] = useState(appointment.status);
  const [startTime, setStartTime] = useState(appointment.startTime);
  const [staffId, setStaffId] = useState(appointment.staffId);
  const [staffName, setStaffName] = useState(appointment.staffName);
  const [modifyState, setModifyState] = useState<ModifyCheck>(initialModify);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [confirmCancel, setConfirmCancel] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState(appointment.staffId);
  const [selectedDate, setSelectedDate] = useState(shop.today);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [slotCache, setSlotCache] = useState<
    Record<string, { slots: Slot[]; fetchedAt: number }>
  >({});
  const [slotError, setSlotError] = useState<{ key: string; message: string } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const slotCacheRef = useRef<Record<string, { slots: Slot[]; fetchedAt: number }>>({});
  const inFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const refreshRef = useRef(0);

  const dates = useMemo(
    () =>
      Array.from(
        { length: Math.min(shop.maxAdvanceDays, 365) + 1 },
        (_, i) => {
          const d = new Date(`${shop.today}T12:00:00Z`);
          d.setUTCDate(d.getUTCDate() + i);
          return d.toISOString().slice(0, 10);
        },
      ),
    [shop.today, shop.maxAdvanceDays],
  );

  const slotTime = (iso: string) =>
    new Intl.DateTimeFormat("en-LK", {
      timeZone: shop.timeZone,
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));

  const fullWhen = (iso: string) =>
    new Intl.DateTimeFormat("en-LK", {
      timeZone: shop.timeZone,
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date(iso));

  const availKey = `${selectedStaffId}|${selectedDate}`;
  const cachedEntry = slotCache[availKey];
  const activeError =
    slotError && slotError.key === availKey ? slotError.message : undefined;
  const loadingSlots = !cachedEntry && !activeError;
  const activeSlots = cachedEntry ? cachedEntry.slots : [];

  const loadBatch = useCallback(
    (targetDate: string, targetStaffId: string, force = false) => {
      const dayKey = `${targetStaffId}|${targetDate}`;
      const existing = slotCacheRef.current[dayKey];
      const nowMs = Date.now();
      if (
        !force &&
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
      if (!force && inFlightRef.current.has(batchKey)) return;

      const query = new URLSearchParams({
        date: targetDate,
        days: String(batchDays),
      });
      if (targetStaffId) query.set("staffId", targetStaffId);

      const promise = fetch(
        `/api/bookings/manage/${encodeURIComponent(token)}/availability?${query}`,
        { cache: "no-store" },
      )
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);
          return data as { days?: Record<string, Slot[]>; slots?: Slot[] };
        })
        .then((data) => {
          const fetchedAt = Date.now();
          const updates: Record<string, { slots: Slot[]; fetchedAt: number }> = {};
          if (data.days) {
            for (const [d, daySlots] of Object.entries(data.days)) {
              updates[`${targetStaffId}|${d}`] = {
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
          setSlotCache((prev) => ({ ...prev, ...updates }));
          setSlotError((prev) => (prev?.key === dayKey ? null : prev));
        })
        .catch((e) => {
          setSlotError({
            key: dayKey,
            message:
              e instanceof Error
                ? e.message
                : "Could not load times. Please try again.",
          });
        })
        .finally(() => {
          inFlightRef.current.delete(batchKey);
        });

      inFlightRef.current.set(batchKey, promise);
    },
    [dates, token],
  );

  useEffect(() => {
    if (!rescheduleOpen || !modifyState.allowed) return;
    const isForced = refresh !== refreshRef.current;
    refreshRef.current = refresh;
    if (isForced) {
      slotCacheRef.current = {};
      setSlotCache({});
      setSlotError(null);
    }
    loadBatch(selectedDate, selectedStaffId, isForced);
  }, [rescheduleOpen, modifyState.allowed, selectedDate, selectedStaffId, refresh, loadBatch]);

  async function handleCancel() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/bookings/cancel/${encodeURIComponent(token)}`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.code === "PAST_CUTOFF") {
          setModifyState({
            allowed: false,
            reason: "PAST_CUTOFF",
            cutoffMins: shop.cutoffMins,
            minutesUntilStart: 0,
          });
        }
        throw new Error(data.error || "Cancellation failed.");
      }
      setStatus("CANCELLED");
      setConfirmCancel(false);
      setRescheduleOpen(false);
      setModifyState({
        allowed: false,
        reason: "NOT_BOOKED",
        cutoffMins: shop.cutoffMins,
        minutesUntilStart: 0,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cancellation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReschedule() {
    if (!selectedSlot) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/bookings/manage/${encodeURIComponent(token)}/reschedule`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: selectedDate,
            startTime: selectedSlot.startTime,
            staffId: selectedStaffId,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          slotCacheRef.current = {};
          setSlotCache({});
          setSelectedSlot(null);
          setRefresh((n) => n + 1);
        }
        throw new Error(data.error || "Could not reschedule appointment.");
      }
      slotCacheRef.current = {};
      setSlotCache({});
      setStartTime(data.startTime);
      setStaffId(data.staffId);
      setStaffName(data.staffName);
      setSelectedSlot(null);
      setRescheduleOpen(false);
      setNotice("Your appointment has been rescheduled.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reschedule appointment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="booking-panel confirmation">
      <p className="eyebrow">YOUR APPOINTMENT</p>
      <span className={`status-badge ${status.toLowerCase()}`}>
        {status.replaceAll("_", " ")}
      </span>
      <h1>{shop.name}</h1>
      <p>{fullWhen(startTime)}</p>
      <p>With {staffName}</p>
      {appointment.clientName && (
        <p className="muted">Booked for {appointment.clientName}</p>
      )}
      <div className="summary-lines">
        {appointment.services.map((s) => (
          <p key={s.id}>
            {s.name} ({s.durationMins} min)
          </p>
        ))}
        {appointment.notes && (
          <p className="confirmation-note">Note: {appointment.notes}</p>
        )}
        {appointment.totalPrice !== null && (
          <strong>
            Rs. {appointment.totalPrice.toLocaleString("en-LK")} · Pay cash at the salon
          </strong>
        )}
      </div>
      {shop.address && (
        <p className="muted">
          {shop.address}
          {shop.mapsUrl && (
            <>
              {" · "}
              <a
                href={shop.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="maps-link"
              >
                Google Maps ↗
              </a>
            </>
          )}
        </p>
      )}

      {notice && (
        <p className="status-banner" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      {status === "CANCELLED" ? (
        <div className="manage-actions">
          <p role="status">Your appointment has been cancelled.</p>
          <a className="primary action-link" href={`/${shop.slug}/book`}>
            Book a new appointment
          </a>
        </div>
      ) : status !== "BOOKED" ? (
        <div className="manage-actions">
          <p className="muted">
            This appointment is {status.replaceAll("_", " ").toLowerCase()} and
            can no longer be changed online.
          </p>
          <a className="secondary action-link" href={`/${shop.slug}`}>
            Back to salon
          </a>
        </div>
      ) : !modifyState.allowed && modifyState.reason === "PAST_CUTOFF" ? (
        <>
          <div className="cutoff-banner">
            <strong>Online changes are closed</strong>
            Online changes close {modifyState.cutoffMins} minutes before your
            appointment. Please call the salon directly to reschedule or cancel.
          </div>
          <div className="manage-actions">
            <a className="primary action-link" href={`tel:${shop.phoneNumber}`}>
              Call {shop.name} ({shop.phoneNumber})
            </a>
            <a className="secondary action-link" href={`/${shop.slug}`}>
              Back to salon
            </a>
          </div>
        </>
      ) : (
        <>
          <p className="muted">
            You can reschedule or cancel online up to {shop.cutoffMins} minutes
            before your appointment.
          </p>

          {rescheduleOpen && (
            <div className="reschedule-box">
              <h3>Choose a new time</h3>
              {eligibleStaff.length > 1 && (
                <>
                  <small className="muted">Professional</small>
                  <div className="staff-chip-row">
                    <button
                      type="button"
                      className={selectedStaffId === "any" ? "selected" : ""}
                      onClick={() => {
                        setSelectedStaffId("any");
                        setSelectedSlot(null);
                      }}
                    >
                      Any available
                    </button>
                    {eligibleStaff.map((s) => (
                      <button
                        type="button"
                        key={s.id}
                        className={selectedStaffId === s.id ? "selected" : ""}
                        onClick={() => {
                          setSelectedStaffId(s.id);
                          setSelectedSlot(null);
                        }}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="date-strip" aria-label="Choose a new date">
                {dates.map((d) => (
                  <button
                    type="button"
                    key={d}
                    className={selectedDate === d ? "selected" : ""}
                    aria-pressed={selectedDate === d}
                    onClick={() => {
                      setSelectedDate(d);
                      setSelectedSlot(null);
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
              <div aria-live="polite" aria-busy={loadingSlots}>
                {loadingSlots ? (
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
                      type="button"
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
                        type="button"
                        key={s.startTime}
                        className={
                          selectedSlot?.startTime === s.startTime
                            ? "selected"
                            : ""
                        }
                        aria-pressed={selectedSlot?.startTime === s.startTime}
                        onClick={() => setSelectedSlot(s)}
                      >
                        {slotTime(s.startTime)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">
                    <strong>No available times on this day</strong>
                    <p>Try another date or choose Any available.</p>
                  </div>
                )}
              </div>
              <div className="manage-actions">
                <button
                  type="button"
                  className="primary"
                  disabled={!selectedSlot || busy || loadingSlots}
                  onClick={handleReschedule}
                >
                  {busy ? "Saving…" : "Confirm new time"}
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setRescheduleOpen(false);
                    setSelectedSlot(null);
                  }}
                >
                  Close reschedule
                </button>
              </div>
            </div>
          )}

          {confirmCancel && (
            <div className="manage-confirm-box">
              <strong>Cancel this appointment?</strong>
              <p className="muted">
                This will free up your slot immediately for other clients.
              </p>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={handleCancel}
              >
                {busy ? "Cancelling…" : "Yes, cancel appointment"}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => setConfirmCancel(false)}
              >
                Keep appointment
              </button>
            </div>
          )}

          {!rescheduleOpen && !confirmCancel && (
            <div className="manage-actions">
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => {
                  setSelectedStaffId(staffId);
                  setSelectedSlot(null);
                  setError("");
                  setNotice("");
                  setRescheduleOpen(true);
                }}
              >
                Reschedule appointment
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setNotice("");
                  setConfirmCancel(true);
                }}
              >
                Cancel appointment
              </button>
              <a className="secondary action-link" href={`/${shop.slug}`}>
                Back to salon
              </a>
            </div>
          )}
        </>
      )}
    </section>
  );
}
