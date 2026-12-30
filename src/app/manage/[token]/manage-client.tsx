"use client";

import { useEffect, useState } from "react";
import type { ModifyCheck } from "@/lib/booking-manage";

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
  const [availability, setAvailability] = useState<{
    key: string;
    slots: Slot[];
    error?: string;
  } | null>(null);
  const [refresh, setRefresh] = useState(0);

  const dates = Array.from(
    { length: Math.min(shop.maxAdvanceDays, 365) + 1 },
    (_, i) => {
      const d = new Date(`${shop.today}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + i);
      return d.toISOString().slice(0, 10);
    },
  );

  const time = (iso: string) =>
    new Intl.DateTimeFormat("en-LK", {
      timeZone: shop.timeZone,
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date(iso));

  const fullWhen = (iso: string) =>
    new Intl.DateTimeFormat("en-LK", {
      timeZone: shop.timeZone,
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date(iso));

  const availKey = JSON.stringify([selectedDate, selectedStaffId, refresh]);
  const loadingSlots = availability?.key !== availKey;

  useEffect(() => {
    if (!rescheduleOpen || !modifyState.allowed) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ date: selectedDate });
    if (selectedStaffId) query.set("staffId", selectedStaffId);
    fetch(`/api/bookings/manage/${encodeURIComponent(token)}/availability?${query}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        return data;
      })
      .then((data) => setAvailability({ key: availKey, slots: data.slots }))
      .catch((e) => {
        if (!controller.signal.aborted) {
          setAvailability({
            key: availKey,
            slots: [],
            error: e.message || "Could not load times. Please try again.",
          });
        }
      });
    return () => controller.abort();
  }, [rescheduleOpen, modifyState.allowed, availKey, selectedDate, selectedStaffId, token]);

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
          setSelectedSlot(null);
          setRefresh((n) => n + 1);
        }
        throw new Error(data.error || "Could not reschedule appointment.");
      }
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
          <a className="primary action-link" href={`/${shop.slug}`}>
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
                  <p className="empty-state">Finding available times…</p>
                ) : availability?.error ? (
                  <div className="empty-state">
                    <p>{availability.error}</p>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setRefresh((n) => n + 1)}
                    >
                      Try again
                    </button>
                  </div>
                ) : availability?.slots.length ? (
                  <div className="time-grid">
                    {availability.slots.map((s) => (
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
                        {time(s.startTime)}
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
                className="primary"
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
