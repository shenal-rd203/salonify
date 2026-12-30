"use client";

import Link from "next/link";
import { useState } from "react";

type SalonSummary = {
  id: string;
  slug: string;
  name: string;
  phoneNumber: string;
  address: string | null;
  timeZone: string;
  createdAt: string;
  isBookingOpen: boolean;
  ownerEmail: string | null;
  ownerName: string | null;
  staffCount: number;
  serviceCount: number;
  appointmentCount: number;
  customerCount: number;
};

export default function SuperAdminConsole({
  adminUser,
  shops,
}: {
  adminUser: { name: string; email: string };
  shops: SalonSummary[];
}) {
  const [query, setQuery] = useState("");

  async function handleLogout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/admin/login");
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? shops.filter((s) =>
        [s.name, s.slug, s.phoneNumber, s.address ?? "", s.ownerEmail ?? ""].some(
          (field) => field.toLowerCase().includes(normalizedQuery),
        ),
      )
    : shops;

  const openCount = shops.filter((s) => s.isBookingOpen).length;
  const totalBookings = shops.reduce((n, s) => n + s.appointmentCount, 0);
  const totalCustomers = shops.reduce((n, s) => n + s.customerCount, 0);

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <div className="admin-brand">
            <strong>Salonify · Super Admin</strong>
            <span>
              {adminUser.name} · {adminUser.email}
            </span>
          </div>
          <div className="admin-topbar-actions">
            <Link href="/superadmin/onboard" className="admin-btn-primary">
              + Onboard Salon
            </Link>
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

      <main className="admin-main">
        <section className="super-stats-grid" aria-label="Platform summary">
          <div className="super-stat-card">
            <span className="admin-control-label">Total Salons</span>
            <strong>{shops.length}</strong>
          </div>
          <div className="super-stat-card">
            <span className="admin-control-label">Online Open</span>
            <strong>{openCount}</strong>
          </div>
          <div className="super-stat-card">
            <span className="admin-control-label">Total Bookings</span>
            <strong>{totalBookings}</strong>
          </div>
          <div className="super-stat-card">
            <span className="admin-control-label">Customers</span>
            <strong>{totalCustomers}</strong>
          </div>
        </section>

        <section className="admin-panel">
          <input
            type="search"
            aria-label="Search salons"
            className="super-search-input"
            placeholder="Search salons by name, slug, phone, address, or owner email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </section>

        <section aria-label="All salons">
          {filtered.length === 0 ? (
            <div className="admin-empty">
              <p>
                {shops.length === 0
                  ? "No salons have been onboarded yet."
                  : `No salons match "${query}".`}
              </p>
              {shops.length === 0 && (
                <Link href="/superadmin/onboard" className="admin-btn-primary">
                  + Onboard First Salon
                </Link>
              )}
            </div>
          ) : (
            <div className="admin-timeline">
              {filtered.map((shop) => (
                <article key={shop.id} className="super-salon-card">
                  <div className="admin-card-top">
                    <div>
                      <div className="admin-card-client">{shop.name}</div>
                      <div className="admin-card-stylist">
                        /{shop.slug} · {shop.timeZone.replaceAll("_", " ")}
                      </div>
                    </div>
                    <span
                      className={`admin-switch ${shop.isBookingOpen ? "open" : "paused"}`}
                    >
                      <span className="admin-dot" aria-hidden="true" />
                      {shop.isBookingOpen ? "Online: Open" : "Online: Paused"}
                    </span>
                  </div>

                  <div className="admin-card-body">
                    <div className="admin-muted">
                      Owner: {shop.ownerEmail ?? "None assigned"} ·{" "}
                      {shop.phoneNumber}
                      {shop.address ? ` · ${shop.address}` : ""}
                    </div>
                    <div className="admin-muted">
                      {shop.staffCount} stylist{shop.staffCount === 1 ? "" : "s"} ·{" "}
                      {shop.serviceCount} service
                      {shop.serviceCount === 1 ? "" : "s"} ·{" "}
                      {shop.appointmentCount} booking
                      {shop.appointmentCount === 1 ? "" : "s"} ·{" "}
                      {shop.customerCount} customer
                      {shop.customerCount === 1 ? "" : "s"}
                    </div>
                  </div>

                  <div className="admin-card-actions">
                    <Link
                      href={`/admin?shopId=${encodeURIComponent(shop.id)}`}
                      className="admin-btn-primary"
                    >
                      Open Dashboard
                    </Link>
                    <Link
                      href={`/admin/settings?shopId=${encodeURIComponent(shop.id)}`}
                      className="admin-btn-secondary"
                    >
                      Settings
                    </Link>
                    <a
                      href={`/${shop.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="admin-btn-secondary"
                    >
                      Booking Page ↗
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
