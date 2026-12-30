"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { AdminSchedulePayload } from "@/lib/admin-schedule-data";

type Props = {
  initialData: AdminSchedulePayload;
  adminUser: {
    name: string;
    email: string;
    role: string;
  };
};

type QuickSource = "PHONE" | "WALK_IN" | "BLOCK";
type StatusFilter = "all" | "active" | "completed";

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((p) => p[0] || "")
    .slice(0, 2)
    .join("")
    .toUpperCase() || "S";

const formatDurationMins = (startIso: string, endIso: string) => {
  const mins = Math.max(
    0,
    Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60_000),
  );
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
};

const formatDisplayDate = (dateStr: string) =>
  new Intl.DateTimeFormat("en-LK", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${dateStr}T12:00:00.000Z`));

const whatsappHref = (phone: string) =>
  `https://wa.me/${phone.replace(/\D/g, "")}`;

function shiftDateString(date: string, deltaDays: number) {
  const d = new Date(`${date}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function currentLocalHHMM(timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  const mins = Number(parts.minute);
  const rounded = Math.ceil(mins / 15) * 15;
  const hour = (Number(parts.hour) + (rounded === 60 ? 1 : 0)) % 24;
  const mm = rounded % 60;
  return `${String(hour).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export default function AdminDashboard({ initialData, adminUser }: Props) {
  const router = useRouter();
  const [data, setData] = useState<AdminSchedulePayload>(initialData);
  const [date, setDate] = useState(initialData.date);
  const [staffFilter, setStaffFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [failedImages, setFailedImages] = useState<Record<string, true>>({});
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [undoAction, setUndoAction] = useState<{
    appointmentId: string;
    previousStatus: string;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    appointmentId: string;
    previousStatus: string;
    nextStatus: "NO_SHOW" | "CANCELLED";
    isBlock: boolean;
    title: string;
    message: string;
    confirmLabel: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [togglingOpen, setTogglingOpen] = useState(false);

  // Delay confirmation state
  const [delayModalMins, setDelayModalMins] = useState<15 | 30 | null>(null);
  const [delayBusy, setDelayBusy] = useState(false);

  // Quick Add drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickSource, setQuickSource] = useState<QuickSource>("PHONE");
  const [quickStaffId, setQuickStaffId] = useState(
    initialData.staff[0]?.id ?? "",
  );
  const [quickDate, setQuickDate] = useState(initialData.date);
  const [quickTime, setQuickTime] = useState(() =>
    currentLocalHHMM(initialData.timeZone),
  );
  const [quickServiceIds, setQuickServiceIds] = useState<string[]>([]);
  const [quickDuration, setQuickDuration] = useState(30);
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickNotes, setQuickNotes] = useState("");
  const [quickStartNow, setQuickStartNow] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [overlapDetected, setOverlapDetected] = useState(false);

  const showToast = useCallback(
    (
      message: string,
      undo: { appointmentId: string; previousStatus: string } | null = null,
    ) => {
      setToast(message);
      setUndoAction(undo);
      window.setTimeout(
        () => {
          setToast((prev) => {
            if (prev === message) {
              setUndoAction(null);
              return "";
            }
            return prev;
          });
        },
        undo ? 6000 : 3500,
      );
    },
    [],
  );

  const fetchSchedule = useCallback(
    async (targetDate: string, silent = false) => {
      try {
        const res = await fetch(
          `/api/admin/schedule?date=${encodeURIComponent(targetDate)}&shopId=${encodeURIComponent(initialData.shop.id)}`,
          { cache: "no-store" },
        );
        if (res.status === 401) {
          router.push("/admin/login");
          return;
        }
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load schedule");
        setData(json);
        if (!silent) setError("");
      } catch (e) {
        if (!silent) {
          setError(e instanceof Error ? e.message : "Failed to load schedule");
        }
      }
    },
    [initialData.shop.id, router],
  );

  // Silent 20-second polling paused when tab is hidden
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      fetchSchedule(date, true);
    }, 20_000);
    return () => window.clearInterval(interval);
  }, [date, fetchSchedule]);

  async function changeDate(nextDate: string) {
    setDate(nextDate);
    setError("");
    await fetchSchedule(nextDate);
  }

  async function toggleBookingOpen() {
    setTogglingOpen(true);
    setError("");
    const next = !data.shop.isBookingOpen;
    try {
      const res = await fetch("/api/admin/booking-status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: data.shop.id,
          isBookingOpen: next,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update switch");
      setData((prev) => ({
        ...prev,
        shop: { ...prev.shop, isBookingOpen: json.isBookingOpen },
      }));
      showToast(
        json.isBookingOpen
          ? "Online bookings are now open."
          : "Online bookings are now paused.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update switch");
    } finally {
      setTogglingOpen(false);
    }
  }

  async function toggleStaffAttendance(staffId: string, current: boolean) {
    setBusyId(`staff-${staffId}`);
    setError("");
    try {
      const res = await fetch("/api/admin/staff-schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: data.shop.id,
          staffId,
          date,
          isWorking: !current,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update attendance");
      setData((prev) => ({
        ...prev,
        staff: prev.staff.map((s) =>
          s.id === staffId ? { ...s, isWorking: json.isWorking } : s,
        ),
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update attendance");
    } finally {
      setBusyId(null);
    }
  }

  async function updateAppointmentStatus(
    appointmentId: string,
    status: string,
    opts?: { previousStatus?: string; isUndo?: boolean },
  ) {
    setBusyId(appointmentId);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/appointments/${encodeURIComponent(appointmentId)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shopId: data.shop.id, status }),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update status");
      setConfirmAction(null);
      await fetchSchedule(date, true);
      const statusLabel = status.replaceAll("_", " ").toLowerCase();
      if (opts?.isUndo) {
        showToast(`Undone — restored to ${statusLabel}.`);
      } else {
        showToast(
          `Marked as ${statusLabel}.`,
          opts?.previousStatus && opts.previousStatus !== status
            ? { appointmentId, previousStatus: opts.previousStatus }
            : null,
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update status");
    } finally {
      setBusyId(null);
    }
  }

  async function applyShopDelay() {
    if (!delayModalMins) return;
    setDelayBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/delay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: data.shop.id,
          minutes: delayModalMins,
          date,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to apply delay");
      setDelayModalMins(null);
      await fetchSchedule(date, true);
      showToast(
        `Shifted ${json.shiftedCount} appointment${json.shiftedCount === 1 ? "" : "s"} forward by +${json.minutes}m.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to apply delay");
    } finally {
      setDelayBusy(false);
    }
  }

  function openQuickAdd(defaultSource: QuickSource = "PHONE") {
    setQuickSource(defaultSource);
    setQuickStaffId(
      staffFilter !== "all" ? staffFilter : (data.staff[0]?.id ?? ""),
    );
    setQuickDate(date);
    setQuickTime(currentLocalHHMM(data.timeZone));
    setQuickServiceIds([]);
    setQuickDuration(30);
    setQuickName("");
    setQuickPhone("");
    setQuickNotes("");
    setQuickStartNow(defaultSource === "WALK_IN");
    setQuickError("");
    setOverlapDetected(false);
    setDrawerOpen(true);
  }

  async function submitQuickAdd(allowOverlap = false) {
    setQuickBusy(true);
    setQuickError("");
    setOverlapDetected(false);
    try {
      const res = await fetch("/api/admin/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: data.shop.id,
          source: quickSource,
          staffId: quickStaffId,
          date: quickDate,
          startTimeLocal: quickTime,
          serviceIds: quickSource === "BLOCK" ? [] : quickServiceIds,
          durationMins: quickDuration,
          clientName: quickName,
          phone: quickSource === "BLOCK" ? "" : quickPhone,
          notes: quickNotes,
          startImmediately: quickSource === "WALK_IN" && quickStartNow,
          allowOverlap,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409 && json.code === "OVERLAP_CONFLICT") {
          setOverlapDetected(true);
        }
        throw new Error(json.error || "Could not save entry");
      }
      setDrawerOpen(false);
      await fetchSchedule(date, true);
      showToast(
        quickSource === "BLOCK"
          ? "Time block added."
          : "Appointment added to timeline.",
      );
    } catch (e) {
      setQuickError(e instanceof Error ? e.message : "Could not save entry");
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/admin/login");
  }

  const markImageFailed = (url: string) => {
    setFailedImages((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat("en-LK", {
      timeZone: data.timeZone,
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));

  // Daily KPI metrics
  const bookedCount = data.appointments.filter((a) => a.status === "BOOKED").length;
  const inChairCount = data.appointments.filter((a) => a.status === "IN_CHAIR").length;
  const estRevenue = data.appointments
    .filter(
      (a) =>
        a.status !== "CANCELLED" &&
        a.status !== "NO_SHOW" &&
        a.status !== "BLOCKED",
    )
    .reduce((sum, a) => sum + (a.totalPrice ?? 0), 0);

  const visibleAppointments = data.appointments.filter((a) => {
    if (staffFilter !== "all" && a.staffId !== staffFilter) return false;
    if (statusFilter === "active") {
      return a.status === "BOOKED" || a.status === "IN_CHAIR";
    }
    if (statusFilter === "completed") {
      return a.status === "COMPLETED";
    }
    return true;
  });

  const selectedQuickServices = data.services.filter((svc) =>
    quickServiceIds.includes(svc.id),
  );
  const quickTotalDuration =
    quickSource !== "BLOCK" && selectedQuickServices.length > 0
      ? selectedQuickServices.reduce((sum, svc) => sum + svc.durationMins, 0)
      : quickDuration;
  const quickTotalPrice = selectedQuickServices.reduce(
    (sum, svc) => sum + svc.price,
    0,
  );

  const shopLogoOk = data.shop.logoUrl && !failedImages[data.shop.logoUrl];

  const toggleQuickService = (id: string) => {
    setQuickServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <div className="dash-brand-row">
            {shopLogoOk ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.shop.logoUrl!}
                alt={`${data.shop.name} logo`}
                className="dash-logo"
                onError={() => markImageFailed(data.shop.logoUrl!)}
              />
            ) : (
              <div className="dash-logo dash-logo-fallback" aria-hidden="true">
                {initials(data.shop.name)}
              </div>
            )}
            <div className="admin-brand">
              <strong>{data.shop.name}</strong>
              <span>
                {adminUser.name} · {data.timeZone.replaceAll("_", " ")}
              </span>
            </div>
          </div>
          <div className="admin-topbar-actions">
            {adminUser.role === "SUPER_ADMIN" && (
              <Link href="/superadmin" className="admin-btn-secondary">
                ← All Salons
              </Link>
            )}
            {(adminUser.role === "OWNER" || adminUser.role === "SUPER_ADMIN") && (
              <Link
                href={
                  adminUser.role === "SUPER_ADMIN"
                    ? `/admin/settings?shopId=${encodeURIComponent(data.shop.id)}`
                    : "/admin/settings"
                }
                className="admin-btn-secondary"
              >
                Settings
              </Link>
            )}
            {adminUser.role === "SUPER_ADMIN" && (
              <Link href="/superadmin/onboard" className="admin-btn-secondary">
                Onboard Salon
              </Link>
            )}
            <a
              href={`/${data.shop.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="admin-btn-secondary"
            >
              Booking Page ↗
            </a>
            <button
              type="button"
              className="admin-btn-secondary"
              onClick={handleLogout}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main dash-main">
        {error && (
          <p className="admin-alert" role="alert">
            {error}
          </p>
        )}
        {toast && (
          <div className="admin-status-toast" role="status">
            <span>{toast}</span>
            {undoAction && (
              <button
                type="button"
                className="admin-toast-undo"
                disabled={busyId === undoAction.appointmentId}
                onClick={() =>
                  updateAppointmentStatus(
                    undoAction.appointmentId,
                    undoAction.previousStatus,
                    { isUndo: true },
                  )
                }
              >
                Undo
              </button>
            )}
          </div>
        )}

        <div className="dash-layout">
          {/* Left Sticky Operations Sidebar (desktop) / Top Stack (mobile) */}
          <aside className="dash-sidebar">
            {/* Compact KPI Pulse Strip */}
            <section className="dash-kpi-strip" aria-label="Daily summary">
              <div className="dash-kpi-card">
                <span className="dash-kpi-label">Upcoming</span>
                <strong className="dash-kpi-value">{bookedCount}</strong>
              </div>
              <div
                className={`dash-kpi-card ${inChairCount > 0 ? "dash-kpi-active" : ""}`}
              >
                <span className="dash-kpi-label">In Chair</span>
                <strong className="dash-kpi-value">{inChairCount}</strong>
              </div>
              <div className="dash-kpi-card">
                <span className="dash-kpi-label">Est. Rev</span>
                <strong className="dash-kpi-value dash-kpi-money">
                  Rs. {estRevenue.toLocaleString("en-LK")}
                </strong>
              </div>
            </section>

            {/* Operational Control Deck */}
            <section className="admin-panel dash-ops-panel" aria-label="Daily operational controls">
              <div className="dash-panel-section">
                <span className="admin-control-label">Storefront Status</span>
                <div className="dash-ops-buttons">
                  <button
                    type="button"
                    aria-pressed={data.shop.isBookingOpen}
                    disabled={togglingOpen}
                    onClick={toggleBookingOpen}
                    className={`admin-switch dash-switch-full ${data.shop.isBookingOpen ? "open" : "paused"}`}
                  >
                    <span className="admin-dot" aria-hidden="true" />
                    {data.shop.isBookingOpen ? "Online: Open" : "Online: Paused"}
                  </button>
                  <button
                    type="button"
                    className="admin-btn-warn"
                    onClick={() => setDelayModalMins(15)}
                  >
                    +15m Delay
                  </button>
                  <button
                    type="button"
                    className="admin-btn-warn"
                    onClick={() => setDelayModalMins(30)}
                  >
                    +30m Delay
                  </button>
                </div>
              </div>

              <div className="dash-panel-divider" />

              <div className="dash-panel-section">
                <span className="admin-control-label">Who’s In Today</span>
                <div className="admin-pill-row admin-pill-scroll dash-team-pills">
                  {data.staff.map((s) => {
                    const avOk = s.avatarUrl && !failedImages[s.avatarUrl];
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className="admin-pill dash-staff-pill"
                        aria-pressed={s.isWorking}
                        disabled={busyId === `staff-${s.id}`}
                        onClick={() => toggleStaffAttendance(s.id, s.isWorking)}
                      >
                        <span className="dash-mini-avatar" aria-hidden="true">
                          {avOk ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={s.avatarUrl!}
                              alt=""
                              onError={() => markImageFailed(s.avatarUrl!)}
                            />
                          ) : (
                            initials(s.name)
                          )}
                        </span>
                        <span>
                          {s.isWorking ? "✓" : "✕"} {s.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </aside>

          {/* Right Main Timeline Area */}
          <div className="dash-timeline-col">
            {/* Editorial Date Header + Filters */}
            <section className="admin-panel dash-date-panel">
              <div className="dash-date-heading-row">
                <div>
                  <h1 className="dash-date-title">{formatDisplayDate(date)}</h1>
                </div>
                {date === data.today && (
                  <span className="dash-today-tag">Today</span>
                )}
              </div>

              <div className="admin-date-bar">
                <div className="admin-date-nav">
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => changeDate(shiftDateString(date, -1))}
                  >
                    ← Prev
                  </button>
                  <input
                    type="date"
                    aria-label="Schedule date"
                    value={date}
                    onChange={(e) => {
                      if (e.target.value) changeDate(e.target.value);
                    }}
                  />
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => changeDate(data.today)}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => changeDate(shiftDateString(date, 1))}
                  >
                    Next →
                  </button>
                </div>
              </div>

              <div className="dash-filters-stack">
                <div
                  className="admin-pill-row admin-pill-scroll"
                  aria-label="Filter by stylist"
                >
                  <button
                    type="button"
                    className="admin-pill admin-pill-filter"
                    aria-pressed={staffFilter === "all"}
                    onClick={() => setStaffFilter("all")}
                  >
                    All ({data.appointments.length})
                  </button>
                  {data.staff.map((s) => {
                    const avOk = s.avatarUrl && !failedImages[s.avatarUrl];
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className="admin-pill admin-pill-filter dash-staff-pill"
                        aria-pressed={staffFilter === s.id}
                        onClick={() => setStaffFilter(s.id)}
                      >
                        <span className="dash-mini-avatar" aria-hidden="true">
                          {avOk ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={s.avatarUrl!}
                              alt=""
                              onError={() => markImageFailed(s.avatarUrl!)}
                            />
                          ) : (
                            initials(s.name)
                          )}
                        </span>
                        <span>{s.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className="dash-status-filter"
                  role="group"
                  aria-label="Filter by status"
                >
                  {(
                    [
                      ["all", "All"],
                      ["active", "Active"],
                      ["completed", "Completed"],
                    ] as [StatusFilter, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className="dash-status-chip"
                      aria-pressed={statusFilter === key}
                      onClick={() => setStatusFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Unified chronological timeline */}
            <section aria-label="Daily timeline">
              {visibleAppointments.length > 0 && (
                <div className="admin-timeline-meta">
                  <span>
                    {visibleAppointments.length} item
                    {visibleAppointments.length === 1 ? "" : "s"}
                  </span>
                  <span>{data.remainingBookedCount} upcoming</span>
                </div>
              )}
              {visibleAppointments.length === 0 ? (
                <div className="admin-empty">
                  <p>
                    {data.appointments.length === 0
                      ? `No appointments or blocks scheduled for ${date}.`
                      : "No appointments match your current filters."}
                  </p>
                  {data.appointments.length === 0 ? (
                    <button
                      type="button"
                      className="admin-btn-primary"
                      onClick={() => openQuickAdd("WALK_IN")}
                    >
                      + Add Walk-In or Phone Booking
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      onClick={() => {
                        setStaffFilter("all");
                        setStatusFilter("all");
                      }}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="admin-timeline">
                  {visibleAppointments.map((a) => {
                    const isBusy = busyId === a.id;
                    const sourceKey = a.source.toLowerCase();
                    const statusKey = a.status.toLowerCase();
                    const staffAvOk =
                      a.staffAvatarUrl && !failedImages[a.staffAvatarUrl];
                    return (
                      <article
                        key={a.id}
                        data-testid={`appt-card-${a.id}`}
                        className={`admin-card source-${sourceKey} status-${statusKey}`}
                      >
                        <div className="admin-card-top">
                          <div className="dash-card-time-row">
                            <span className="admin-card-time">
                              {formatTime(a.startTime)} – {formatTime(a.endTime)}
                            </span>
                            <span className="dash-card-duration">
                              {formatDurationMins(a.startTime, a.endTime)}
                            </span>
                          </div>
                          <div className="admin-badges">
                            <span className={`admin-badge src-${sourceKey}`}>
                              {a.source.replaceAll("_", " ")}
                            </span>
                            <span className={`admin-badge st-${statusKey}`}>
                              {a.status.replaceAll("_", " ")}
                            </span>
                          </div>
                        </div>

                        <div className="admin-card-body">
                          <div className="admin-card-client">
                            <span>{a.clientName || "Guest"}</span>
                            {a.noShowStrikes > 0 && (
                              <span className="admin-strike-badge">
                                ⚠ {a.noShowStrikes} no-show
                                {a.noShowStrikes === 1 ? "" : "s"}
                              </span>
                            )}
                          </div>

                          <div className="dash-card-stylist-row">
                            <span className="dash-mini-avatar" aria-hidden="true">
                              {staffAvOk ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={a.staffAvatarUrl!}
                                  alt=""
                                  onError={() => markImageFailed(a.staffAvatarUrl!)}
                                />
                              ) : (
                                initials(a.staffName)
                              )}
                            </span>
                            <span className="admin-card-stylist">{a.staffName}</span>
                          </div>

                          {a.services.length > 0 && (
                            <div className="dash-card-services">
                              <span>{a.services.map((s) => s.name).join(", ")}</span>
                              {a.totalPrice !== null && (
                                <strong>
                                  Rs. {a.totalPrice.toLocaleString("en-LK")}
                                </strong>
                              )}
                            </div>
                          )}

                          {a.phoneNumber && (
                            <div className="dash-contact-row">
                              <a
                                href={`tel:${a.phoneNumber}`}
                                className="dash-contact-chip"
                              >
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                                </svg>
                                {a.phoneNumber}
                              </a>
                              <a
                                href={whatsappHref(a.phoneNumber)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="dash-contact-chip dash-wa-chip"
                              >
                                WhatsApp ↗
                              </a>
                            </div>
                          )}

                          {a.notes && <div className="admin-card-note">{a.notes}</div>}
                        </div>

                        <div className="admin-card-actions">
                          {a.status === "BOOKED" && (
                            <>
                              <button
                                type="button"
                                className="admin-btn-primary"
                                disabled={isBusy}
                                onClick={() =>
                                  updateAppointmentStatus(a.id, "IN_CHAIR", {
                                    previousStatus: a.status,
                                  })
                                }
                              >
                                In Chair
                              </button>
                              <button
                                type="button"
                                className="admin-btn-secondary"
                                disabled={isBusy}
                                onClick={() =>
                                  updateAppointmentStatus(a.id, "COMPLETED", {
                                    previousStatus: a.status,
                                  })
                                }
                              >
                                Complete
                              </button>
                              <button
                                type="button"
                                className="admin-btn-danger"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmAction({
                                    appointmentId: a.id,
                                    previousStatus: a.status,
                                    nextStatus: "NO_SHOW",
                                    isBlock: false,
                                    title: "Mark as No-Show?",
                                    message: `This will mark ${a.clientName || "this guest"} as a no-show and add a strike to their profile. You can undo this anytime.`,
                                    confirmLabel: "Confirm No-Show",
                                  })
                                }
                              >
                                No-Show
                              </button>
                              <button
                                type="button"
                                className="admin-btn-secondary"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmAction({
                                    appointmentId: a.id,
                                    previousStatus: a.status,
                                    nextStatus: "CANCELLED",
                                    isBlock: false,
                                    title: "Cancel this booking?",
                                    message: `This will cancel ${a.clientName || "this guest"}’s appointment and free up the time slot. You can restore it anytime.`,
                                    confirmLabel: "Confirm Cancel",
                                  })
                                }
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {a.status === "IN_CHAIR" && (
                            <>
                              <button
                                type="button"
                                className="admin-btn-primary"
                                disabled={isBusy}
                                onClick={() =>
                                  updateAppointmentStatus(a.id, "COMPLETED", {
                                    previousStatus: a.status,
                                  })
                                }
                              >
                                Complete
                              </button>
                              <button
                                type="button"
                                className="admin-btn-secondary"
                                disabled={isBusy}
                                onClick={() =>
                                  updateAppointmentStatus(a.id, "BOOKED", {
                                    previousStatus: a.status,
                                  })
                                }
                              >
                                Back to Booked
                              </button>
                            </>
                          )}
                          {a.status === "COMPLETED" && (
                            <>
                              <button
                                type="button"
                                className="admin-btn-secondary"
                                disabled={isBusy}
                                onClick={() =>
                                  updateAppointmentStatus(a.id, "IN_CHAIR", {
                                    previousStatus: a.status,
                                  })
                                }
                              >
                                Back to In Chair
                              </button>
                              <button
                                type="button"
                                className="admin-btn-secondary"
                                disabled={isBusy}
                                onClick={() =>
                                  updateAppointmentStatus(a.id, "BOOKED", {
                                    previousStatus: a.status,
                                  })
                                }
                              >
                                Back to Booked
                              </button>
                            </>
                          )}
                          {a.status === "NO_SHOW" && (
                            <button
                              type="button"
                              className="admin-btn-secondary"
                              disabled={isBusy}
                              onClick={() =>
                                updateAppointmentStatus(a.id, "BOOKED", {
                                  previousStatus: a.status,
                                })
                              }
                            >
                              Undo No-Show
                            </button>
                          )}
                          {a.status === "CANCELLED" && (
                            <button
                              type="button"
                              className="admin-btn-secondary"
                              disabled={isBusy}
                              onClick={() =>
                                updateAppointmentStatus(
                                  a.id,
                                  a.source === "BLOCK" ? "BLOCKED" : "BOOKED",
                                  { previousStatus: a.status },
                                )
                              }
                            >
                              {a.source === "BLOCK"
                                ? "Restore Block"
                                : "Restore Booking"}
                            </button>
                          )}
                          {a.status === "BLOCKED" && (
                            <button
                              type="button"
                              className="admin-btn-danger"
                              disabled={isBusy}
                              onClick={() =>
                                setConfirmAction({
                                  appointmentId: a.id,
                                  previousStatus: a.status,
                                  nextStatus: "CANCELLED",
                                  isBlock: true,
                                  title: "Remove this time block?",
                                  message:
                                    "This will open the blocked time slot back up for bookings. You can restore it anytime.",
                                  confirmLabel: "Confirm Remove Block",
                                })
                              }
                            >
                              Remove Block
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* 5-Second Floating Quick Add FAB */}
      <button
        type="button"
        className="admin-fab"
        aria-label="Quick Add"
        onClick={() => openQuickAdd("PHONE")}
      >
        + Quick Add
      </button>

      {/* Quick Add Drawer */}
      {drawerOpen && (
        <div
          className="admin-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Quick Add Entry"
          onClick={(e) => {
            if (e.target === e.currentTarget && !quickBusy) setDrawerOpen(false);
          }}
        >
          <div className="admin-drawer">
            <div className="admin-sheet-handle" aria-hidden="true" />
            <div className="admin-drawer-header">
              <h2>Quick Add</h2>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={quickBusy}
                onClick={() => setDrawerOpen(false)}
              >
                Close
              </button>
            </div>

            <div className="admin-drawer-body">
              <div className="admin-tabs">
              {(
                [
                  ["PHONE", "Phone Call"],
                  ["WALK_IN", "Walk-In"],
                  ["BLOCK", "Time Block"],
                ] as [QuickSource, string][]
              ).map(([src, label]) => (
                <button
                  key={src}
                  type="button"
                  aria-pressed={quickSource === src}
                  onClick={() => {
                    setQuickSource(src);
                    setOverlapDetected(false);
                    setQuickError("");
                    setQuickStartNow(src === "WALK_IN");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {quickError && (
              <p className="admin-alert" role="alert">
                {quickError}
              </p>
            )}

            <div className="admin-field">
              <label htmlFor="quick-staff">Stylist</label>
              <select
                id="quick-staff"
                value={quickStaffId}
                onChange={(e) => setQuickStaffId(e.target.value)}
              >
                {data.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.isWorking ? "" : " (Off today)"}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-grid-2">
              <div className="admin-field">
                <label htmlFor="quick-date">Date</label>
                <input
                  id="quick-date"
                  type="date"
                  value={quickDate}
                  onChange={(e) => setQuickDate(e.target.value)}
                />
              </div>
              <div className="admin-field">
                <label htmlFor="quick-time">Start Time</label>
                <input
                  id="quick-time"
                  type="time"
                  value={quickTime}
                  onChange={(e) => setQuickTime(e.target.value)}
                />
              </div>
            </div>

            {quickSource !== "BLOCK" && data.services.length > 0 && (
              <div className="admin-field">
                <label>Services (optional)</label>
                <div className="admin-pill-row">
                  {data.services.map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      className="admin-pill"
                      aria-pressed={quickServiceIds.includes(svc.id)}
                      onClick={() => toggleQuickService(svc.id)}
                    >
                      {svc.name} ({svc.durationMins}m)
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(quickSource === "BLOCK" || quickServiceIds.length === 0) && (
              <div className="admin-field">
                <label>Duration</label>
                <div className="admin-pill-row">
                  {[15, 30, 45, 60, 90].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className="admin-pill"
                      aria-pressed={quickDuration === mins}
                      onClick={() => setQuickDuration(mins)}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="admin-field">
              <label htmlFor="quick-name">
                {quickSource === "BLOCK" ? "Reason (optional)" : "Client Name (optional)"}
              </label>
              <input
                id="quick-name"
                placeholder={quickSource === "BLOCK" ? "e.g. Lunch break" : "e.g. Amila"}
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
              />
            </div>

            {quickSource !== "BLOCK" && (
              <div className="admin-field">
                <label htmlFor="quick-phone">
                  WhatsApp Mobile (optional)
                </label>
                <input
                  id="quick-phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="077 123 4567"
                  value={quickPhone}
                  onChange={(e) => setQuickPhone(e.target.value)}
                />
              </div>
            )}

            <div className="admin-field">
              <label htmlFor="quick-notes">Note (optional)</label>
              <textarea
                id="quick-notes"
                rows={2}
                maxLength={500}
                placeholder="Any note for the stylist"
                value={quickNotes}
                onChange={(e) => setQuickNotes(e.target.value)}
              />
            </div>

            {quickSource === "WALK_IN" && (
              <label className="admin-checkbox-row">
                <input
                  type="checkbox"
                  checked={quickStartNow}
                  onChange={(e) => setQuickStartNow(e.target.checked)}
                />
                Seat now (mark as In Chair immediately)
              </label>
            )}
            </div>

            <div className="admin-drawer-actions">
              <div className="dash-quick-summary">
                <span>Duration: {quickTotalDuration} min</span>
                {quickSource !== "BLOCK" && quickTotalPrice > 0 && (
                  <strong>Rs. {quickTotalPrice.toLocaleString("en-LK")}</strong>
                )}
              </div>
              <button
                type="button"
                className="admin-btn-primary"
                disabled={quickBusy || !quickStaffId}
                onClick={() => submitQuickAdd(false)}
              >
                {quickBusy
                  ? "Saving…"
                  : quickSource === "BLOCK"
                    ? "Save Time Block"
                    : "Save Booking"}
              </button>
              {overlapDetected && (
                <button
                  type="button"
                  className="admin-btn-warn"
                  disabled={quickBusy}
                  onClick={() => submitQuickAdd(true)}
                >
                  Save anyway (allow overlap)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Vital Action Confirmation Modal */}
      {confirmAction && (
        <div
          className="admin-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={confirmAction.title}
          onClick={(e) => {
            if (e.target === e.currentTarget && busyId !== confirmAction.appointmentId) {
              setConfirmAction(null);
            }
          }}
        >
          <div className="admin-drawer">
            <div className="admin-sheet-handle" aria-hidden="true" />
            <div className="admin-drawer-header">
              <h2>{confirmAction.title}</h2>
            </div>
            <div className="admin-drawer-body">
              <p className="admin-muted" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                {confirmAction.message}
              </p>
            </div>
            <div className="admin-drawer-actions">
              <button
                type="button"
                className="admin-btn-danger-solid"
                disabled={busyId === confirmAction.appointmentId}
                onClick={() =>
                  updateAppointmentStatus(
                    confirmAction.appointmentId,
                    confirmAction.nextStatus,
                    { previousStatus: confirmAction.previousStatus },
                  )
                }
              >
                {busyId === confirmAction.appointmentId
                  ? "Updating…"
                  : confirmAction.confirmLabel}
              </button>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={busyId === confirmAction.appointmentId}
                onClick={() => setConfirmAction(null)}
              >
                Keep as is
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Delay Confirmation Modal */}
      {delayModalMins !== null && (
        <div
          className="admin-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Emergency Shop Delay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !delayBusy) setDelayModalMins(null);
          }}
        >
          <div className="admin-drawer">
            <div className="admin-sheet-handle" aria-hidden="true" />
            <div className="admin-drawer-header">
              <h2>Shift schedule +{delayModalMins}m?</h2>
            </div>
            <div className="admin-drawer-body">
              <p className="admin-muted" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                This will shift{" "}
                <strong>{data.remainingBookedCount}</strong> remaining{" "}
                booked appointment{data.remainingBookedCount === 1 ? "" : "s"} on{" "}
                <strong>{date}</strong> forward by{" "}
                <strong>{delayModalMins} minutes</strong>.
              </p>
            </div>
            <div className="admin-drawer-actions">
              <button
                type="button"
                className="admin-btn-primary"
                disabled={delayBusy}
                onClick={applyShopDelay}
              >
                {delayBusy
                  ? "Shifting…"
                  : `Confirm +${delayModalMins}m Delay`}
              </button>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={delayBusy}
                onClick={() => setDelayModalMins(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
