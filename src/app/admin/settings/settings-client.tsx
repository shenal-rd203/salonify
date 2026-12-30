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
type ServiceItem = AdminSettingsPayload["services"][number];
type StaffItem = AdminSettingsPayload["staff"][number];

type ServiceDraft = {
  name: string;
  category: Category;
  durationMins: number;
  price: number;
  description: string;
  imageUrl: string;
};

type StaffDraft = {
  name: string;
  title: string;
  avatarUrl: string;
  displayOrder: number;
  serviceIds: string[];
};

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
  const [tagline, setTagline] = useState(initialData.shop.tagline ?? "");
  const [about, setAbout] = useState(initialData.shop.about ?? "");
  const [galleryUrls, setGalleryUrls] = useState<string[]>(
    initialData.shop.galleryUrls ?? [],
  );
  const [galleryDrafts, setGalleryDrafts] = useState<string[]>(
    initialData.shop.galleryUrls ?? [],
  );
  const [newGalleryUrl, setNewGalleryUrl] = useState("");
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
  const [newSvcDescription, setNewSvcDescription] = useState("");
  const [newSvcImageUrl, setNewSvcImageUrl] = useState("");
  const [newSvcCategory, setNewSvcCategory] = useState<Category>("GENTS");
  const [newSvcDuration, setNewSvcDuration] = useState(30);
  const [newSvcPrice, setNewSvcPrice] = useState(1500);
  const [newSvcStaffIds, setNewSvcStaffIds] = useState<string[]>(
    initialData.staff.filter((s) => s.isActive).map((s) => s.id),
  );

  // Edit / delete service state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceDraft, setServiceDraft] = useState<ServiceDraft | null>(null);
  const [confirmDeleteServiceId, setConfirmDeleteServiceId] = useState<string | null>(null);

  // New staff form state
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffTitle, setNewStaffTitle] = useState("");
  const [newStaffAvatar, setNewStaffAvatar] = useState("");
  const [newStaffOrder, setNewStaffOrder] = useState(
    initialData.staff.length + 1,
  );
  const [newStaffServiceIds, setNewStaffServiceIds] = useState<string[]>([]);

  // Edit / delete staff state
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffDraft, setStaffDraft] = useState<StaffDraft | null>(null);
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);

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

  async function persistShopSettings(
    overrides?: { logoUrl?: string; galleryUrls?: string[] },
    message = "Shop profile & operating hours saved.",
  ): Promise<boolean> {
    setBusy(true);
    setError("");
    const nextLogo = overrides?.logoUrl !== undefined ? overrides.logoUrl : logoUrl;
    const nextGallery =
      overrides?.galleryUrls !== undefined ? overrides.galleryUrls : galleryUrls;
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: data.shop.id,
          name: shopName,
          tagline,
          about,
          phoneNumber,
          address,
          mapsUrl,
          logoUrl: nextLogo,
          galleryUrls: nextGallery,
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
      setTagline(json.shop.tagline ?? "");
      setAbout(json.shop.about ?? "");
      setLogoUrl(json.shop.logoUrl ?? "");
      const savedGallery: string[] = json.shop.galleryUrls ?? [];
      setGalleryUrls(savedGallery);
      setGalleryDrafts(savedGallery);
      setOperatingHours(json.settings.operatingHours);
      notify(message);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save settings");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveShopSettings(event: React.FormEvent) {
    event.preventDefault();
    await persistShopSettings(
      { galleryUrls: galleryDrafts.map((u) => u.trim()).filter(Boolean) },
      "Shop profile & operating hours saved.",
    );
  }

  async function handleAddGalleryPhoto() {
    const trimmed = newGalleryUrl.trim();
    if (!trimmed) return;
    if (galleryUrls.includes(trimmed)) {
      setError("That photo URL is already in your gallery.");
      return;
    }
    const next = [...galleryUrls, trimmed];
    const ok = await persistShopSettings({ galleryUrls: next }, "Gallery photo added.");
    if (ok) setNewGalleryUrl("");
  }

  async function handleSaveGalleryPhoto(idx: number) {
    const trimmed = (galleryDrafts[idx] ?? "").trim();
    if (!trimmed) {
      setError("Enter a valid image URL or click Remove.");
      return;
    }
    const next = galleryUrls.map((url, i) => (i === idx ? trimmed : url));
    await persistShopSettings({ galleryUrls: next }, "Gallery photo updated.");
  }

  async function handleRemoveGalleryPhoto(idx: number) {
    const next = galleryUrls.filter((_, i) => i !== idx);
    await persistShopSettings({ galleryUrls: next }, "Gallery photo removed.");
  }

  async function handleRemoveLogo() {
    await persistShopSettings({ logoUrl: "" }, "Logo removed.");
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
          description: newSvcDescription,
          imageUrl: newSvcImageUrl,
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
      setNewSvcDescription("");
      setNewSvcImageUrl("");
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
  ): Promise<boolean> {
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
        staff:
          patch.staffIds !== undefined
            ? prev.staff.map((st) => {
                const has = updated.staffIds.includes(st.id);
                const nextIds = has
                  ? Array.from(new Set([...st.serviceIds, serviceId]))
                  : st.serviceIds.filter((id) => id !== serviceId);
                return { ...st, serviceIds: nextIds };
              })
            : prev.staff,
      }));
      notify(message);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update service");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startEditService(svc: ServiceItem) {
    setConfirmDeleteServiceId(null);
    setEditingServiceId(svc.id);
    setServiceDraft({
      name: svc.name,
      category: svc.category,
      durationMins: svc.durationMins,
      price: svc.price,
      description: svc.description ?? "",
      imageUrl: svc.imageUrl ?? "",
    });
  }

  async function saveEditService(event: React.FormEvent, svcId: string) {
    event.preventDefault();
    if (!serviceDraft) return;
    const ok = await patchService(
      svcId,
      {
        name: serviceDraft.name,
        category: serviceDraft.category,
        durationMins: serviceDraft.durationMins,
        price: serviceDraft.price,
        description: serviceDraft.description,
        imageUrl: serviceDraft.imageUrl,
      },
      `Saved changes to "${serviceDraft.name}".`,
    );
    if (ok) {
      setEditingServiceId(null);
      setServiceDraft(null);
    }
  }

  async function deleteService(svc: ServiceItem) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/services/${encodeURIComponent(svc.id)}?shopId=${encodeURIComponent(data.shop.id)}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not delete service");
      setData((prev) => ({
        ...prev,
        services: prev.services.filter((s) => s.id !== svc.id),
        staff: prev.staff.map((st) => ({
          ...st,
          serviceIds: st.serviceIds.filter((id) => id !== svc.id),
        })),
      }));
      setConfirmDeleteServiceId(null);
      if (editingServiceId === svc.id) {
        setEditingServiceId(null);
        setServiceDraft(null);
      }
      notify(`Deleted service "${svc.name}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete service");
      setConfirmDeleteServiceId(null);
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
          title: newStaffTitle,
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
        services: prev.services.map((svc) =>
          created.serviceIds.includes(svc.id)
            ? { ...svc, staffIds: Array.from(new Set([...svc.staffIds, created.id])) }
            : svc,
        ),
      }));
      setNewStaffName("");
      setNewStaffTitle("");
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
  ): Promise<boolean> {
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
        services:
          patch.serviceIds !== undefined
            ? prev.services.map((svc) => {
                const has = updated.serviceIds.includes(svc.id);
                const nextIds = has
                  ? Array.from(new Set([...svc.staffIds, staffId]))
                  : svc.staffIds.filter((id) => id !== staffId);
                return { ...svc, staffIds: nextIds };
              })
            : prev.services,
      }));
      notify(message);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update stylist");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startEditStaff(s: StaffItem) {
    setConfirmDeleteStaffId(null);
    setEditingStaffId(s.id);
    setStaffDraft({
      name: s.name,
      title: s.title ?? "",
      avatarUrl: s.avatarUrl ?? "",
      displayOrder: s.displayOrder,
      serviceIds: s.serviceIds,
    });
  }

  async function saveEditStaff(event: React.FormEvent, staffId: string) {
    event.preventDefault();
    if (!staffDraft) return;
    const ok = await patchStaff(
      staffId,
      {
        name: staffDraft.name,
        title: staffDraft.title,
        avatarUrl: staffDraft.avatarUrl,
        displayOrder: staffDraft.displayOrder,
        serviceIds: staffDraft.serviceIds,
      },
      `Saved changes to "${staffDraft.name}".`,
    );
    if (ok) {
      setEditingStaffId(null);
      setStaffDraft(null);
    }
  }

  async function deleteStaff(s: StaffItem) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/staff/${encodeURIComponent(s.id)}?shopId=${encodeURIComponent(data.shop.id)}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not delete stylist");
      setData((prev) => ({
        ...prev,
        staff: prev.staff.filter((st) => st.id !== s.id),
        services: prev.services.map((svc) => ({
          ...svc,
          staffIds: svc.staffIds.filter((id) => id !== s.id),
        })),
      }));
      setConfirmDeleteStaffId(null);
      if (editingStaffId === s.id) {
        setEditingStaffId(null);
        setStaffDraft(null);
      }
      notify(`Deleted stylist "${s.name}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete stylist");
      setConfirmDeleteStaffId(null);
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
              <div className="inline-form-grid">
                <div className="admin-field">
                  <label htmlFor="settings-tagline">Tagline (optional)</label>
                  <input
                    id="settings-tagline"
                    maxLength={80}
                    placeholder="e.g. Hair & Grooming Studio"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="settings-address">Address</label>
                  <input
                    id="settings-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
              </div>
              <div className="admin-field">
                <label htmlFor="settings-about">About Salon (optional)</label>
                <textarea
                  id="settings-about"
                  rows={3}
                  maxLength={1000}
                  placeholder="Share your salon's story, specialties, and atmosphere…"
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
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
                  {logoUrl.trim() && (
                    <div className="settings-inline-preview">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={logoUrl.trim()}
                        alt="Salon logo preview"
                        className="settings-thumb"
                      />
                      <button
                        type="button"
                        className="admin-btn-danger"
                        disabled={busy}
                        onClick={handleRemoveLogo}
                      >
                        Remove logo
                      </button>
                    </div>
                  )}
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
              <h2>Salon Gallery Photos</h2>
              <p className="admin-muted" style={{ marginTop: -4, marginBottom: 12 }}>
                Add up to 8 photo URLs for the storefront hero gallery. Changes save immediately.
              </p>
              <div className="onboard-staff-row">
                <input
                  className="admin-input"
                  type="url"
                  inputMode="url"
                  aria-label="Add gallery photo URL"
                  placeholder="https://images.unsplash.com/..."
                  value={newGalleryUrl}
                  onChange={(e) => setNewGalleryUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="admin-btn-secondary"
                  disabled={busy || !newGalleryUrl.trim() || galleryUrls.length >= 8}
                  onClick={handleAddGalleryPhoto}
                >
                  + Add
                </button>
              </div>
              {galleryUrls.length > 0 && (
                <div className="settings-gallery-list">
                  {galleryUrls.map((url, idx) => {
                    const draftVal = galleryDrafts[idx] ?? url;
                    const dirty = draftVal.trim() !== url;
                    return (
                      <div key={`${idx}-${url}`} className="settings-gallery-row">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`Gallery ${idx + 1}`}
                          className="settings-thumb"
                        />
                        <input
                          className="admin-input"
                          type="url"
                          inputMode="url"
                          aria-label={`Gallery photo ${idx + 1} URL`}
                          value={draftVal}
                          onChange={(e) => {
                            const val = e.target.value;
                            setGalleryDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? val : item)),
                            );
                          }}
                        />
                        <div className="settings-gallery-actions">
                          <button
                            type="button"
                            className="admin-btn-secondary"
                            disabled={busy || !dirty}
                            onClick={() => handleSaveGalleryPhoto(idx)}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="admin-btn-danger"
                            disabled={busy}
                            onClick={() => handleRemoveGalleryPhoto(idx)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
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
                <div className="inline-form-grid">
                  <div className="admin-field">
                    <label htmlFor="new-svc-desc">Description (optional)</label>
                    <input
                      id="new-svc-desc"
                      maxLength={300}
                      placeholder="Short note shown on storefront"
                      value={newSvcDescription}
                      onChange={(e) => setNewSvcDescription(e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="new-svc-img">Image URL (optional)</label>
                    <input
                      id="new-svc-img"
                      type="url"
                      inputMode="url"
                      placeholder="https://..."
                      value={newSvcImageUrl}
                      onChange={(e) => setNewSvcImageUrl(e.target.value)}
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
              {data.services.map((svc) => {
                const isEditing = editingServiceId === svc.id && serviceDraft;
                const confirmingDelete = confirmDeleteServiceId === svc.id;
                return (
                  <article
                    key={svc.id}
                    className={`service-item-card ${svc.isActive ? "" : "archived"}`}
                  >
                    <div className="hours-row-head">
                      <div className="settings-item-lead">
                        {svc.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={svc.imageUrl}
                            alt={svc.name}
                            className="settings-thumb"
                          />
                        )}
                        <div>
                          <strong>{svc.name}</strong>
                          <div className="admin-muted">
                            {svc.category === "GENTS" ? "Gents" : "Ladies / Unisex"} ·{" "}
                            {svc.durationMins} min · Rs.{" "}
                            {svc.price.toLocaleString("en-LK")}
                            {!svc.isActive && " · Archived"}
                          </div>
                          {svc.description && (
                            <div className="admin-muted">{svc.description}</div>
                          )}
                        </div>
                      </div>
                      <div className="settings-card-actions">
                        <button
                          type="button"
                          className="admin-btn-secondary"
                          disabled={busy}
                          onClick={() =>
                            isEditing
                              ? (setEditingServiceId(null), setServiceDraft(null))
                              : startEditService(svc)
                          }
                        >
                          {isEditing ? "Cancel" : "Edit"}
                        </button>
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
                        {!confirmingDelete ? (
                          <button
                            type="button"
                            className="admin-btn-danger"
                            disabled={busy}
                            onClick={() => {
                              setEditingServiceId(null);
                              setServiceDraft(null);
                              setConfirmDeleteServiceId(svc.id);
                            }}
                          >
                            Delete
                          </button>
                        ) : (
                          <div className="settings-inline-confirm">
                            <button
                              type="button"
                              className="admin-btn-danger"
                              disabled={busy}
                              onClick={() => deleteService(svc)}
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              className="admin-btn-secondary"
                              disabled={busy}
                              onClick={() => setConfirmDeleteServiceId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {isEditing && serviceDraft && (
                      <form
                        className="settings-edit-form"
                        onSubmit={(e) => saveEditService(e, svc.id)}
                      >
                        <div className="inline-form-grid">
                          <div className="admin-field">
                            <label htmlFor={`edit-svc-name-${svc.id}`}>Name</label>
                            <input
                              id={`edit-svc-name-${svc.id}`}
                              required
                              value={serviceDraft.name}
                              onChange={(e) =>
                                setServiceDraft({
                                  ...serviceDraft,
                                  name: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="admin-field">
                            <label htmlFor={`edit-svc-cat-${svc.id}`}>Category</label>
                            <select
                              id={`edit-svc-cat-${svc.id}`}
                              value={serviceDraft.category}
                              onChange={(e) =>
                                setServiceDraft({
                                  ...serviceDraft,
                                  category: e.target.value as Category,
                                })
                              }
                            >
                              <option value="GENTS">Gents</option>
                              <option value="LADIES_UNISEX">Ladies / Unisex</option>
                            </select>
                          </div>
                          <div className="admin-field">
                            <label htmlFor={`edit-svc-dur-${svc.id}`}>
                              Duration (mins)
                            </label>
                            <input
                              id={`edit-svc-dur-${svc.id}`}
                              type="number"
                              min={5}
                              max={480}
                              required
                              value={serviceDraft.durationMins}
                              onChange={(e) =>
                                setServiceDraft({
                                  ...serviceDraft,
                                  durationMins: Number(e.target.value),
                                })
                              }
                            />
                          </div>
                          <div className="admin-field">
                            <label htmlFor={`edit-svc-price-${svc.id}`}>
                              Price (LKR)
                            </label>
                            <input
                              id={`edit-svc-price-${svc.id}`}
                              type="number"
                              min={0}
                              step="0.01"
                              required
                              value={serviceDraft.price}
                              onChange={(e) =>
                                setServiceDraft({
                                  ...serviceDraft,
                                  price: Number(e.target.value),
                                })
                              }
                            />
                          </div>
                        </div>
                        <div className="inline-form-grid">
                          <div className="admin-field">
                            <label htmlFor={`edit-svc-desc-${svc.id}`}>
                              Description (optional)
                            </label>
                            <input
                              id={`edit-svc-desc-${svc.id}`}
                              maxLength={300}
                              value={serviceDraft.description}
                              onChange={(e) =>
                                setServiceDraft({
                                  ...serviceDraft,
                                  description: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="admin-field">
                            <label htmlFor={`edit-svc-img-${svc.id}`}>
                              Image URL (optional)
                            </label>
                            <input
                              id={`edit-svc-img-${svc.id}`}
                              type="url"
                              inputMode="url"
                              placeholder="https://..."
                              value={serviceDraft.imageUrl}
                              onChange={(e) =>
                                setServiceDraft({
                                  ...serviceDraft,
                                  imageUrl: e.target.value,
                                })
                              }
                            />
                            {serviceDraft.imageUrl.trim() && (
                              <div className="settings-inline-preview">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={serviceDraft.imageUrl.trim()}
                                  alt="Service preview"
                                  className="settings-thumb"
                                />
                                <button
                                  type="button"
                                  className="admin-btn-danger"
                                  onClick={() =>
                                    setServiceDraft({
                                      ...serviceDraft,
                                      imageUrl: "",
                                    })
                                  }
                                >
                                  Remove image
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="settings-card-actions">
                          <button
                            type="submit"
                            className="admin-btn-primary"
                            disabled={busy}
                          >
                            {busy ? "Saving…" : "Save changes"}
                          </button>
                          <button
                            type="button"
                            className="admin-btn-secondary"
                            disabled={busy}
                            onClick={() => {
                              setEditingServiceId(null);
                              setServiceDraft(null);
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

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
                );
              })}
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
                    <label htmlFor="new-staff-title">Role / Title (optional)</label>
                    <input
                      id="new-staff-title"
                      maxLength={60}
                      placeholder="e.g. Senior Stylist"
                      value={newStaffTitle}
                      onChange={(e) => setNewStaffTitle(e.target.value)}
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
              {data.staff.map((s) => {
                const isEditing = editingStaffId === s.id && staffDraft;
                const confirmingDelete = confirmDeleteStaffId === s.id;
                return (
                  <article
                    key={s.id}
                    className={`service-item-card ${s.isActive ? "" : "archived"}`}
                  >
                    <div className="hours-row-head">
                      <div className="settings-item-lead">
                        {s.avatarUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={s.avatarUrl}
                            alt={s.name}
                            className="settings-thumb settings-avatar-thumb"
                          />
                        )}
                        <div>
                          <strong>{s.name}</strong>
                          <div className="admin-muted">
                            {s.title ? `${s.title} · ` : ""}Order: {s.displayOrder} ·{" "}
                            {s.isActive ? "Active" : "Inactive"}
                          </div>
                        </div>
                      </div>
                      <div className="settings-card-actions">
                        <button
                          type="button"
                          className="admin-btn-secondary"
                          disabled={busy}
                          onClick={() =>
                            isEditing
                              ? (setEditingStaffId(null), setStaffDraft(null))
                              : startEditStaff(s)
                          }
                        >
                          {isEditing ? "Cancel" : "Edit"}
                        </button>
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
                        {!confirmingDelete ? (
                          <button
                            type="button"
                            className="admin-btn-danger"
                            disabled={busy}
                            onClick={() => {
                              setEditingStaffId(null);
                              setStaffDraft(null);
                              setConfirmDeleteStaffId(s.id);
                            }}
                          >
                            Delete
                          </button>
                        ) : (
                          <div className="settings-inline-confirm">
                            <button
                              type="button"
                              className="admin-btn-danger"
                              disabled={busy}
                              onClick={() => deleteStaff(s)}
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              className="admin-btn-secondary"
                              disabled={busy}
                              onClick={() => setConfirmDeleteStaffId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {isEditing && staffDraft && (
                      <form
                        className="settings-edit-form"
                        onSubmit={(e) => saveEditStaff(e, s.id)}
                      >
                        <div className="inline-form-grid">
                          <div className="admin-field">
                            <label htmlFor={`edit-staff-name-${s.id}`}>Name</label>
                            <input
                              id={`edit-staff-name-${s.id}`}
                              required
                              value={staffDraft.name}
                              onChange={(e) =>
                                setStaffDraft({
                                  ...staffDraft,
                                  name: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="admin-field">
                            <label htmlFor={`edit-staff-title-${s.id}`}>
                              Role / Title (optional)
                            </label>
                            <input
                              id={`edit-staff-title-${s.id}`}
                              maxLength={60}
                              value={staffDraft.title}
                              onChange={(e) =>
                                setStaffDraft({
                                  ...staffDraft,
                                  title: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="admin-field">
                            <label htmlFor={`edit-staff-avatar-${s.id}`}>
                              Avatar URL (optional)
                            </label>
                            <input
                              id={`edit-staff-avatar-${s.id}`}
                              type="url"
                              inputMode="url"
                              placeholder="https://..."
                              value={staffDraft.avatarUrl}
                              onChange={(e) =>
                                setStaffDraft({
                                  ...staffDraft,
                                  avatarUrl: e.target.value,
                                })
                              }
                            />
                            {staffDraft.avatarUrl.trim() && (
                              <div className="settings-inline-preview">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={staffDraft.avatarUrl.trim()}
                                  alt="Stylist avatar preview"
                                  className="settings-thumb settings-avatar-thumb"
                                />
                                <button
                                  type="button"
                                  className="admin-btn-danger"
                                  onClick={() =>
                                    setStaffDraft({
                                      ...staffDraft,
                                      avatarUrl: "",
                                    })
                                  }
                                >
                                  Remove photo
                                </button>
                              </div>
                            )}
                          </div>
                          <div className="admin-field">
                            <label htmlFor={`edit-staff-order-${s.id}`}>
                              Display Order
                            </label>
                            <input
                              id={`edit-staff-order-${s.id}`}
                              type="number"
                              min={0}
                              max={999}
                              value={staffDraft.displayOrder}
                              onChange={(e) =>
                                setStaffDraft({
                                  ...staffDraft,
                                  displayOrder: Number(e.target.value),
                                })
                              }
                            />
                          </div>
                        </div>
                        <div className="admin-field">
                          <label>Qualified Services</label>
                          <div className="matrix-row">
                            {data.services
                              .filter((svc) => svc.isActive)
                              .map((svc) => {
                                const assigned = staffDraft.serviceIds.includes(
                                  svc.id,
                                );
                                return (
                                  <button
                                    key={svc.id}
                                    type="button"
                                    className="admin-pill"
                                    aria-pressed={assigned}
                                    onClick={() =>
                                      setStaffDraft({
                                        ...staffDraft,
                                        serviceIds: assigned
                                          ? staffDraft.serviceIds.filter(
                                              (id) => id !== svc.id,
                                            )
                                          : [...staffDraft.serviceIds, svc.id],
                                      })
                                    }
                                  >
                                    {svc.name}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                        <div className="settings-card-actions">
                          <button
                            type="submit"
                            className="admin-btn-primary"
                            disabled={busy}
                          >
                            {busy ? "Saving…" : "Save changes"}
                          </button>
                          <button
                            type="button"
                            className="admin-btn-secondary"
                            disabled={busy}
                            onClick={() => {
                              setEditingStaffId(null);
                              setStaffDraft(null);
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
