"use client";

import Link from "next/link";
import { useState } from "react";
import {
  WEEKDAYS,
  type OperatingHoursMap,
  type ShiftRange,
  type Weekday,
} from "@/lib/admin-settings";
import type { AdminSettingsPayload } from "@/lib/admin-settings-data";

type Tab = "shop" | "services" | "staff";
type Category = "GENTS" | "LADIES_UNISEX";

export default function SettingsClient({
  initialData,
  isSuperAdmin = false,
}: {
  initialData: AdminSettingsPayload;
  isSuperAdmin?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("shop");
  const [data, setData] = useState<AdminSettingsPayload>(initialData);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);

  // Shop & settings form state
  const [shopName, setShopName] = useState(initialData.shop.name);
  const [phoneNumber, setPhoneNumber] = useState(initialData.shop.phoneNumber);
  const [address, setAddress] = useState(initialData.shop.address ?? "");
  const [mapsUrl, setMapsUrl] = useState(initialData.shop.mapsUrl ?? "");
  const [logoUrl, setLogoUrl] = useState(initialData.shop.logoUrl ?? "");
  const [timeZone, setTimeZone] = useState(initialData.shop.timeZone);
  const [minNoticeHours, setMinNoticeHours] = useState(
    initialData.settings.minNoticeHours,
  );
  const [maxAdvanceDays, setMaxAdvanceDays] = useState(
    initialData.settings.maxAdvanceDays,
  );
  const [bufferMins, setBufferMins] = useState(initialData.settings.bufferMins);
  const [cancelCutoffMins, setCancelCutoffMins] = useState(
    initialData.settings.cancelCutoffMins,
  );
  const [operatingHours, setOperatingHours] = useState<OperatingHoursMap>(
    initialData.settings.operatingHours,
  );

  // New service form state
  const [newSvcName, setNewSvcName] = useState("");
  const [newSvcCategory, setNewSvcCategory] = useState<Category>("GENTS");
  const [newSvcDuration, setNewSvcDuration] = useState(30);
  const [newSvcPrice, setNewSvcPrice] = useState(1500);
  const [newSvcStaffIds, setNewSvcStaffIds] = useState<string[]>(
    initialData.staff.filter((s) => s.isActive).map((s) => s.id),
  );

  // New staff form state
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffAvatar, setNewStaffAvatar] = useState("");
  const [newStaffOrder, setNewStaffOrder] = useState(
    initialData.staff.length + 1,
  );
  const [newStaffServiceIds, setNewStaffServiceIds] = useState<string[]>([]);

  function notify(msg: string) {
    setToast(msg);
    setError("");
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? "" : prev));
    }, 3500);
  }

  function updateDay(day: Weekday, shifts: ShiftRange[] | null) {
    setOperatingHours((prev) => ({ ...prev, [day]: shifts }));
  }

  function updateShift(
    day: Weekday,
    index: number,
    field: "open" | "close",
    value: string,
  ) {
    const current = operatingHours[day] ?? [];
    const next = current.map((s, i) =>
      i === index ? { ...s, [field]: value } : s,
    );
    updateDay(day, next);
  }

  async function saveShopSettings(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: data.shop.id,
          name: shopName,
          phoneNumber,
          address,
          mapsUrl,
          logoUrl,
          timeZone,
          minNoticeHours,
          maxAdvanceDays,
          bufferMins,
          cancelCutoffMins,
          operatingHours,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save settings");
      setData(json);
      setOperatingHours(json.settings.operatingHours);
      notify("Shop profile & operating hours saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save settings");
    } finally {
      setBusy(false);
    }
  }

  async function addService(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: data.shop.id,
          name: newSvcName,
          category: newSvcCategory,
          durationMins: newSvcDuration,
          price: newSvcPrice,
          staffIds: newSvcStaffIds,
        }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || "Could not add service");
      setData((prev) => ({
        ...prev,
        services: [...prev.services, created],
        staff: prev.staff.map((s) =>
          created.staffIds.includes(s.id)
            ? { ...s, serviceIds: Array.from(new Set([...s.serviceIds, created.id])) }
            : s,
        ),
      }));
      setNewSvcName("");
      notify(`Added service "${created.name}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add service");
    } finally {
      setBusy(false);
    }
  }

  async function patchService(
    serviceId: string,
    patch: Record<string, unknown>,
    message: string,
  ) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/services/${encodeURIComponent(serviceId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shopId: data.shop.id, ...patch }),
        },
      );
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error || "Could not update service");
      setData((prev) => ({
        ...prev,
        services: prev.services.map((s) => (s.id === serviceId ? updated : s)),
      }));
      notify(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update service");
    } finally {
      setBusy(false);
    }
  }

  async function addStaff(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: data.shop.id,
          name: newStaffName,
          avatarUrl: newStaffAvatar,
          displayOrder: newStaffOrder,
          serviceIds: newStaffServiceIds,
        }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || "Could not add stylist");
      setData((prev) => ({
        ...prev,
        staff: [...prev.staff, created],
      }));
      setNewStaffName("");
      setNewStaffAvatar("");
      setNewStaffOrder((n) => n + 1);
      setNewStaffServiceIds([]);
      notify(`Added stylist "${created.name}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add stylist");
    } finally {
      setBusy(false);
    }
  }

  async function patchStaff(
    staffId: string,
    patch: Record<string, unknown>,
    message: string,
  ) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/staff/${encodeURIComponent(staffId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shopId: data.shop.id, ...patch }),
      });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error || "Could not update stylist");
      setData((prev) => ({
        ...prev,
        staff: prev.staff.map((s) => (s.id === staffId ? updated : s)),
      }));
      notify(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update stylist");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <div className="admin-brand">
            <strong>{data.shop.name} · Settings</strong>
            <span>/{data.shop.slug}</span>
          </div>
          <div className="admin-topbar-actions">
            {isSuperAdmin && (
              <Link href="/superadmin" className="admin-btn-secondary">
                All Salons
              </Link>
            )}
            <Link
              href={
                isSuperAdmin
                  ? `/admin?shopId=${encodeURIComponent(data.shop.id)}`
                  : "/admin"
              }
              className="admin-btn-secondary"
            >
              ← Dashboard
            </Link>
            <a
              href={`/${data.shop.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="admin-btn-secondary"
            >
              Booking Page ↗
            </a>
          </div>
        </div>
      </header>

      <main className="admin-main">
        {error && (
          <p className="admin-alert" role="alert">
            {error}
          </p>
        )}
        {toast && (
          <p className="admin-status-toast" role="status">
            {toast}
          </p>
        )}

        <div className="admin-tabs">
          <button
            type="button"
            aria-pressed={tab === "shop"}
            onClick={() => setTab("shop")}
          >
            Shop & Hours
          </button>
          <button
            type="button"
            aria-pressed={tab === "services"}
            onClick={() => setTab("services")}
          >
            Services & Skills
          </button>
          <button
            type="button"
            aria-pressed={tab === "staff"}
            onClick={() => setTab("staff")}
          >
            Staff
          </button>
        </div>

        {tab === "shop" && (
          <form onSubmit={saveShopSettings}>
            <section className="settings-section">
              <h2>Salon Profile</h2>
              <div className="inline-form-grid">
                <div className="admin-field">
                  <label htmlFor="settings-name">Salon Name</label>
                  <input
                    id="settings-name"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="settings-phone">Phone Number</label>
                  <input
                    id="settings-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                  />
                </div>
              </div>
              <div className="admin-field">
                <label htmlFor="settings-address">Address</label>
                <input
                  id="settings-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className="inline-form-grid">
                <div className="admin-field">
                  <label htmlFor="settings-maps">Google Maps URL</label>
                  <input
                    id="settings-maps"
                    type="url"
                    inputMode="url"
                    placeholder="https://maps.google.com/?q=..."
                    value={mapsUrl}
                    onChange={(e) => setMapsUrl(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="settings-logo">Logo URL (optional)</label>
                  <input
                    id="settings-logo"
                    type="url"
                    inputMode="url"
                    placeholder="https://..."
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="settings-tz">Timezone</label>
                  <input
                    id="settings-tz"
                    required
                    value={timeZone}
                    onChange={(e) => setTimeZone(e.target.value)}
                  />
                </div>
              </div>
            </section>

            <section className="settings-section">
              <h2>Booking Guardrails</h2>
              <div className="inline-form-grid-compact">
                <div className="admin-field">
                  <label htmlFor="settings-notice">Min Notice (hours)</label>
                  <input
                    id="settings-notice"
                    type="number"
                    min={0}
                    max={168}
                    value={minNoticeHours}
                    onChange={(e) => setMinNoticeHours(Number(e.target.value))}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="settings-advance">Max Advance (days)</label>
                  <input
                    id="settings-advance"
                    type="number"
                    min={1}
                    max={365}
                    value={maxAdvanceDays}
                    onChange={(e) => setMaxAdvanceDays(Number(e.target.value))}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="settings-buffer">Cleanup Buffer (mins)</label>
                  <input
                    id="settings-buffer"
                    type="number"
                    min={0}
                    max={120}
                    value={bufferMins}
                    onChange={(e) => setBufferMins(Number(e.target.value))}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="settings-cutoff">Cancel Cutoff (mins)</label>
                  <input
                    id="settings-cutoff"
                    type="number"
                    min={0}
                    max={1440}
                    value={cancelCutoffMins}
                    onChange={(e) => setCancelCutoffMins(Number(e.target.value))}
                  />
                </div>
              </div>
            </section>

            <section className="settings-section">
              <h2>Split Operating Hours</h2>
              <div className="hours-grid">
                {WEEKDAYS.map((day) => {
                  const shifts = operatingHours[day];
                  const isOpen = Boolean(shifts && shifts.length > 0);
                  return (
                    <div key={day} className="hours-row">
                      <div className="hours-row-head">
                        <strong>{day}</strong>
                        <div className="admin-control-group">
                          <button
                            type="button"
                            className="admin-pill"
                            aria-pressed={isOpen}
                            onClick={() =>
                              updateDay(
                                day,
                                isOpen
                                  ? null
                                  : [
                                      { open: "09:00", close: "13:00" },
                                      { open: "14:00", close: "19:30" },
                                    ],
                              )
                            }
                          >
                            {isOpen ? "Open" : "Closed"}
                          </button>
                          {isOpen && (shifts?.length ?? 0) < 4 && (
                            <button
                              type="button"
                              className="admin-btn-secondary"
                              onClick={() =>
                                updateDay(day, [
                                  ...(shifts ?? []),
                                  { open: "14:00", close: "19:00" },
                                ])
                              }
                            >
                              + Add shift
                            </button>
                          )}
                        </div>
                      </div>
                      {shifts?.map((shift, idx) => (
                        <div key={idx} className="hours-shift">
                          <input
                            type="time"
                            aria-label={`${day} shift ${idx + 1} open`}
                            value={shift.open}
                            onChange={(e) =>
                              updateShift(day, idx, "open", e.target.value)
                            }
                          />
                          <span>to</span>
                          <input
                            type="time"
                            aria-label={`${day} shift ${idx + 1} close`}
                            value={shift.close}
                            onChange={(e) =>
                              updateShift(day, idx, "close", e.target.value)
                            }
                          />
                          {shifts.length > 1 && (
                            <button
                              type="button"
                              className="admin-btn-danger"
                              onClick={() =>
                                updateDay(
                                  day,
                                  shifts.filter((_, i) => i !== idx),
                                )
                              }
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </section>

            <button
              type="submit"
              className="admin-btn-primary admin-submit-btn"
              disabled={busy}
            >
              {busy ? "Saving…" : "Save Shop & Hours"}
            </button>
          </form>
        )}

        {tab === "services" && (
          <>
            <section className="settings-section">
              <h2>Add Service</h2>
              <form onSubmit={addService}>
                <div className="inline-form-grid">
                  <div className="admin-field">
                    <label htmlFor="new-svc-name">Service Name</label>
                    <input
                      id="new-svc-name"
                      required
                      placeholder="e.g. Express Trim"
                      value={newSvcName}
                      onChange={(e) => setNewSvcName(e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="new-svc-cat">Category</label>
                    <select
                      id="new-svc-cat"
                      value={newSvcCategory}
                      onChange={(e) =>
                        setNewSvcCategory(e.target.value as Category)
                      }
                    >
                      <option value="GENTS">Gents</option>
                      <option value="LADIES_UNISEX">Ladies / Unisex</option>
                    </select>
                  </div>
                  <div className="admin-field">
                    <label htmlFor="new-svc-dur">Duration (mins)</label>
                    <input
                      id="new-svc-dur"
                      type="number"
                      min={5}
                      max={480}
                      required
                      value={newSvcDuration}
                      onChange={(e) => setNewSvcDuration(Number(e.target.value))}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="new-svc-price">Price (LKR)</label>
                    <input
                      id="new-svc-price"
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={newSvcPrice}
                      onChange={(e) => setNewSvcPrice(Number(e.target.value))}
                    />
                  </div>
                </div>
                <div className="admin-field">
                  <label>Assigned Stylists</label>
                  <div className="matrix-row">
                    {data.staff.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="admin-pill"
                        aria-pressed={newSvcStaffIds.includes(s.id)}
                        onClick={() =>
                          setNewSvcStaffIds((prev) =>
                            prev.includes(s.id)
                              ? prev.filter((id) => id !== s.id)
                              : [...prev, s.id],
                          )
                        }
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  className="admin-btn-primary admin-submit-btn"
                  disabled={busy}
                >
                  + Add Service
                </button>
              </form>
            </section>

            <section className="settings-section">
              <h2>Existing Services ({data.services.length})</h2>
              {data.services.map((svc) => (
                <article
                  key={svc.id}
                  className={`service-item-card ${svc.isActive ? "" : "archived"}`}
                >
                  <div className="hours-row-head">
                    <div>
                      <strong>{svc.name}</strong>
                      <div className="admin-muted">
                        {svc.category === "GENTS" ? "Gents" : "Ladies / Unisex"} ·{" "}
                        {svc.durationMins} min · Rs.{" "}
                        {svc.price.toLocaleString("en-LK")}
                        {!svc.isActive && " · Archived"}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={
                        svc.isActive ? "admin-btn-danger" : "admin-btn-secondary"
                      }
                      disabled={busy}
                      onClick={() =>
                        patchService(
                          svc.id,
                          { isActive: !svc.isActive },
                          svc.isActive
                            ? `Archived "${svc.name}".`
                            : `Restored "${svc.name}".`,
                        )
                      }
                    >
                      {svc.isActive ? "Archive" : "Restore"}
                    </button>
                  </div>
                  <div className="matrix-row">
                    <span className="admin-control-label">Stylists:</span>
                    {data.staff.map((s) => {
                      const assigned = svc.staffIds.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          className="admin-pill"
                          aria-pressed={assigned}
                          disabled={busy}
                          onClick={() => {
                            const nextStaffIds = assigned
                              ? svc.staffIds.filter((id) => id !== s.id)
                              : [...svc.staffIds, s.id];
                            patchService(
                              svc.id,
                              { staffIds: nextStaffIds },
                              `Updated stylists for "${svc.name}".`,
                            );
                          }}
                        >
                          {s.name}
                        </button>
                      );
                    })}
                  </div>
                </article>
              ))}
            </section>
          </>
        )}

        {tab === "staff" && (
          <>
            <section className="settings-section">
              <h2>Add Stylist</h2>
              <form onSubmit={addStaff}>
                <div className="inline-form-grid">
                  <div className="admin-field">
                    <label htmlFor="new-staff-name">Name</label>
                    <input
                      id="new-staff-name"
                      required
                      placeholder="e.g. Tharushi"
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="new-staff-avatar">Avatar URL (optional)</label>
                    <input
                      id="new-staff-avatar"
                      type="url"
                      inputMode="url"
                      placeholder="https://..."
                      value={newStaffAvatar}
                      onChange={(e) => setNewStaffAvatar(e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="new-staff-order">Display Order</label>
                    <input
                      id="new-staff-order"
                      type="number"
                      min={0}
                      max={999}
                      value={newStaffOrder}
                      onChange={(e) => setNewStaffOrder(Number(e.target.value))}
                    />
                  </div>
                </div>
                <div className="admin-field">
                  <label>Qualified Services</label>
                  <div className="matrix-row">
                    {data.services
                      .filter((s) => s.isActive)
                      .map((svc) => (
                        <button
                          key={svc.id}
                          type="button"
                          className="admin-pill"
                          aria-pressed={newStaffServiceIds.includes(svc.id)}
                          onClick={() =>
                            setNewStaffServiceIds((prev) =>
                              prev.includes(svc.id)
                                ? prev.filter((id) => id !== svc.id)
                                : [...prev, svc.id],
                            )
                          }
                        >
                          {svc.name}
                        </button>
                      ))}
                  </div>
                </div>
                <button
                  type="submit"
                  className="admin-btn-primary admin-submit-btn"
                  disabled={busy}
                >
                  + Add Stylist
                </button>
              </form>
            </section>

            <section className="settings-section">
              <h2>Team ({data.staff.length})</h2>
              {data.staff.map((s) => (
                <article
                  key={s.id}
                  className={`service-item-card ${s.isActive ? "" : "archived"}`}
                >
                  <div className="hours-row-head">
                    <div>
                      <strong>{s.name}</strong>
                      <div className="admin-muted">
                        Order: {s.displayOrder} ·{" "}
                        {s.isActive ? "Active" : "Inactive"}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={
                        s.isActive ? "admin-btn-danger" : "admin-btn-secondary"
                      }
                      disabled={busy}
                      onClick={() =>
                        patchStaff(
                          s.id,
                          { isActive: !s.isActive },
                          s.isActive
                            ? `Deactivated "${s.name}".`
                            : `Activated "${s.name}".`,
                        )
                      }
                    >
                      {s.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </article>
              ))}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
