"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getShopOperatingStatus,
  getWeeklyHoursSchedule,
} from "@/lib/shop-status";
import { localDate } from "@/lib/shop-time";
import {
  AVAILABILITY_BATCH_DAYS,
  prefetchShopAvailability,
} from "@/lib/slot-prefetch";
import type { StorefrontShop } from "@/lib/shop-storefront";

type CategoryFilter = "ALL" | "GENTS" | "LADIES_UNISEX";

const money = (n: number) =>
  `Rs. ${n.toLocaleString("en-LK", { maximumFractionDigits: 2 })}`;

const formatDuration = (mins: number) => {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((part) => part[0] || "")
    .slice(0, 2)
    .join("")
    .toUpperCase() || "S";

export default function SalonStorefront({ shop }: { shop: StorefrontShop }) {
  const [filter, setFilter] = useState<CategoryFilter>("ALL");
  const [showAllServices, setShowAllServices] = useState(false);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, true>>({});
  const [shareToast, setShareToast] = useState(false);
  const [liveStatus, setLiveStatus] = useState(shop.operatingStatus);
  const [liveWeeklyHours, setLiveWeeklyHours] = useState(shop.weeklyHours);
  const [liveToday, setLiveToday] = useState(shop.today);
  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setLiveStatus(
        getShopOperatingStatus(
          shop.operatingHours,
          shop.timeZone,
          shop.isOpen,
          now,
        ),
      );
      setLiveWeeklyHours(
        getWeeklyHoursSchedule(shop.operatingHours, shop.timeZone, now),
      );
      setLiveToday(localDate(now, shop.timeZone));
    };
    const timer = window.setTimeout(syncClock, 0);
    const interval = window.setInterval(syncClock, 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [shop.operatingHours, shop.timeZone, shop.isOpen]);

  const warmServiceAvailability = useCallback(
    (serviceId: string) => {
      if (!shop.isOpen) return;
      const eligible = shop.staff.filter((st) => st.serviceIds.includes(serviceId));
      const staffId = eligible.length === 1 ? eligible[0].id : "any";
      prefetchShopAvailability({
        slug: shop.slug,
        date: liveToday,
        days: Math.min(AVAILABILITY_BATCH_DAYS, shop.maxAdvanceDays + 1),
        serviceIds: [serviceId],
        staffId,
      });
    },
    [shop.isOpen, shop.slug, shop.staff, shop.maxAdvanceDays, liveToday],
  );

  const warmFirstService = useCallback(() => {
    const first = shop.services[0];
    if (first) warmServiceAvailability(first.id);
  }, [shop.services, warmServiceAvailability]);

  const validGallery = shop.galleryUrls.filter((url) => !failedImages[url]);
  const hasGents = shop.services.some((s) => s.category === "GENTS");
  const hasLadies = shop.services.some((s) => s.category === "LADIES_UNISEX");
  const showCategoryTabs = hasGents && hasLadies;

  const filteredServices =
    filter === "ALL"
      ? shop.services
      : shop.services.filter((s) => s.category === filter);
  const visibleServices = showAllServices
    ? filteredServices
    : filteredServices.slice(0, 6);
  const hasMoreServices = filteredServices.length > 6;

  const aboutLong = Boolean(shop.about && shop.about.length > 165);
  const logoOk = shop.logoUrl && !failedImages[shop.logoUrl];

  function markImageFailed(url: string) {
    setFailedImages((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }

  function handleCarouselScroll() {
    const el = carouselRef.current;
    if (!el || el.clientWidth <= 0) return;
    const index = Math.round(el.scrollLeft / el.clientWidth);
    setActiveSlide(Math.max(0, Math.min(index, Math.max(validGallery.length - 1, 0))));
  }

  async function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: shop.name, url });
        return;
      } catch {
        // User cancelled or native share unsupported; fall back to clipboard.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareToast(true);
      window.setTimeout(() => setShareToast(false), 2400);
    } catch {
      // Clipboard blocked in non-secure contexts
    }
  }

  return (
    <div className="sf-store-shell">
      {/* Top Hero Gallery */}
      <div className="sf-gallery-wrap">
        <div className="sf-gallery-controls">
          <Link href="/" className="sf-glass-pill sf-brand-pill">
            salonify
          </Link>
          <div className="sf-gallery-right">
            {shareToast && (
              <span className="sf-share-toast" role="status">
                Link copied
              </span>
            )}
            <button
              type="button"
              className="sf-glass-icon"
              aria-label="Share salon link"
              onClick={handleShare}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
            </button>
          </div>
        </div>

        {validGallery.length > 0 ? (
          <>
            {/* Mobile scroll-snap carousel */}
            <div
              ref={carouselRef}
              className="sf-carousel"
              aria-label={`${shop.name} photos`}
              onScroll={handleCarouselScroll}
            >
              {validGallery.map((url, idx) => (
                <div key={url} className="sf-carousel-slide">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`${shop.name} photo ${idx + 1}`}
                    onError={() => markImageFailed(url)}
                  />
                </div>
              ))}
            </div>
            {validGallery.length > 1 && (
              <span className="sf-slide-counter" aria-hidden="true">
                {activeSlide + 1} / {validGallery.length}
              </span>
            )}

            {/* Desktop editorial photo grid */}
            <div
              className={`sf-photo-grid sf-photo-grid-${Math.min(validGallery.length, 3)}`}
            >
              {validGallery.slice(0, 3).map((url, idx) => (
                <div
                  key={url}
                  className={`sf-photo-tile ${idx === 0 ? "sf-photo-main" : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`${shop.name} interior ${idx + 1}`}
                    onError={() => markImageFailed(url)}
                  />
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="sf-hero-fallback">
            <div className="sf-hero-fallback-inner">
              <div className="sf-hero-monogram">{initials(shop.name)}</div>
              <span>{shop.tagline || shop.name}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Layout */}
      <div className="sf-store-container">
        <main className="sf-store-main">
          {/* Overlapping venue header */}
          <section className="sf-venue-header">
            <div className="sf-venue-title-row">
              {logoOk ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={shop.logoUrl!}
                  alt={`${shop.name} logo`}
                  className="sf-venue-logo"
                  onError={() => markImageFailed(shop.logoUrl!)}
                />
              ) : (
                <div className="sf-venue-logo sf-venue-logo-fallback" aria-hidden="true">
                  {initials(shop.name)}
                </div>
              )}
              <div className="sf-venue-title-text">
                <h1>{shop.name}</h1>
                {shop.tagline && <p className="sf-venue-tagline">{shop.tagline}</p>}
              </div>
            </div>

            <div className="sf-venue-status-row">
              <span
                className={`sf-status-pill ${liveStatus.isOpenNow ? "open" : "closed"}`}
              >
                <span className="sf-status-dot" aria-hidden="true" />
                {liveStatus.label}
              </span>
              {liveStatus.todayHours && (
                <span className="sf-today-hours">
                  Today: {liveStatus.todayHours}
                </span>
              )}
            </div>

            {(shop.address || shop.mapsUrl) && (
              <div className="sf-address-chip">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>{shop.address || "View salon location"}</span>
                {shop.mapsUrl && (
                  <a
                    href={shop.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sf-maps-inline-link"
                  >
                    View on Google Maps ↗
                  </a>
                )}
              </div>
            )}

            {!shop.isOpen && (
              <div className="sf-paused-banner" role="alert">
                <h2>Online booking is currently paused</h2>
                <p>
                  Please call{" "}
                  <a href={`tel:${shop.phone}`}>
                    <strong>{shop.phone}</strong>
                  </a>{" "}
                  to arrange your appointment directly with the salon.
                </p>
              </div>
            )}
          </section>

          {/* About */}
          {shop.about && (
            <section className="sf-store-section" aria-labelledby="about-heading">
              <h2 id="about-heading">About</h2>
              <p
                className={`sf-about-text ${aboutLong && !aboutExpanded ? "clamped" : ""}`}
              >
                {shop.about}
              </p>
              {aboutLong && (
                <button
                  type="button"
                  className="sf-text-link-btn"
                  onClick={() => setAboutExpanded((v) => !v)}
                >
                  {aboutExpanded ? "Show less" : "Read more"}
                </button>
              )}
            </section>
          )}

          {/* Services */}
          <section className="sf-store-section" aria-labelledby="services-heading">
            <div className="sf-section-head">
              <h2 id="services-heading">Services</h2>
              <span className="sf-section-count">
                {filteredServices.length}
              </span>
            </div>

            {showCategoryTabs && (
              <div className="sf-chip-tabs" role="group" aria-label="Filter services by category">
                {(
                  [
                    ["ALL", "All"],
                    ["GENTS", "Gents"],
                    ["LADIES_UNISEX", "Ladies / Unisex"],
                  ] as [CategoryFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filter === key}
                    onClick={() => {
                      setFilter(key);
                      setShowAllServices(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {visibleServices.length === 0 ? (
              <div className="sf-empty-card">No services listed yet.</div>
            ) : (
              <div className="sf-service-cards">
                {visibleServices.map((svc) => {
                  const thumbOk = svc.imageUrl && !failedImages[svc.imageUrl];
                  return (
                    <article key={svc.id} className="sf-service-row">
                      {thumbOk && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={svc.imageUrl!}
                          alt={svc.name}
                          className="sf-service-thumb"
                          onError={() => markImageFailed(svc.imageUrl!)}
                        />
                      )}
                      <div className="sf-service-info">
                        <h3>{svc.name}</h3>
                        <span className="sf-service-duration">
                          {formatDuration(svc.durationMins)}
                        </span>
                        {svc.description && (
                          <p className="sf-service-desc">{svc.description}</p>
                        )}
                        <strong className="sf-service-price">
                          {money(svc.price)}
                        </strong>
                      </div>
                      {shop.isOpen && (
                        <Link
                          href={`/${shop.slug}/book?serviceId=${encodeURIComponent(svc.id)}`}
                          className="sf-book-chip-btn"
                          onPointerEnter={() => warmServiceAvailability(svc.id)}
                          onTouchStart={() => warmServiceAvailability(svc.id)}
                        >
                          Book
                        </Link>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {hasMoreServices && (
              <button
                type="button"
                className="sf-see-all-btn"
                onClick={() => setShowAllServices((v) => !v)}
              >
                {showAllServices
                  ? "Show fewer services"
                  : `See all ${filteredServices.length} services`}
              </button>
            )}
          </section>

          {/* Team */}
          {shop.staff.length > 0 && (
            <section className="sf-store-section" aria-labelledby="team-heading">
              <div className="sf-section-head">
                <h2 id="team-heading">Team</h2>
                {shop.isOpen && (
                  <Link href={`/${shop.slug}/book`} className="sf-section-link">
                    Book with team
                  </Link>
                )}
              </div>
              <div className="sf-team-strip">
                {shop.staff.map((member) => {
                  const avatarOk = member.avatarUrl && !failedImages[member.avatarUrl];
                  const inner = (
                    <>
                      <span className="sf-team-avatar">
                        {avatarOk ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={member.avatarUrl!}
                            alt={member.name}
                            onError={() => markImageFailed(member.avatarUrl!)}
                          />
                        ) : (
                          initials(member.name)
                        )}
                      </span>
                      <strong>{member.name}</strong>
                      {member.title && <small>{member.title}</small>}
                    </>
                  );

                  return shop.isOpen ? (
                    <Link
                      key={member.id}
                      href={`/${shop.slug}/book?staffId=${encodeURIComponent(member.id)}`}
                      className="sf-team-card"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div key={member.id} className="sf-team-card">
                      {inner}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Opening Times */}
          <section className="sf-store-section" aria-labelledby="hours-heading">
            <h2 id="hours-heading">Opening times</h2>
            <div className="sf-info-card">
              <ul className="sf-hours-list">
                {liveWeeklyHours.map((row) => (
                  <li
                    key={row.day}
                    className={`${row.isToday ? "today" : ""} ${row.isOpen ? "" : "closed"}`}
                  >
                    <span className="sf-hours-day">
                      <span
                        className={`sf-hours-dot ${row.isOpen ? "open" : ""}`}
                        aria-hidden="true"
                      />
                      {row.label}
                    </span>
                    <span className="sf-hours-time">
                      {row.hoursText.split(", ").map((shift) => (
                        <span key={shift} className="sf-hours-range">
                          {shift}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Additional Information / Real Policies */}
          <section className="sf-store-section" aria-labelledby="info-heading">
            <h2 id="info-heading">Additional information</h2>
            <div className="sf-info-card">
              <ul className="sf-policy-list">
                <li>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span>Instant WhatsApp confirmation & 2-hour reminder</span>
                </li>
                <li>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span>Pay cash at the salon — no advance payment needed</span>
                </li>
                <li>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span>
                    Reschedule or cancel online up to {shop.cancelCutoffMins}{" "}
                    minutes before
                  </span>
                </li>
              </ul>
            </div>
          </section>

          {/* Location & Contact */}
          <section className="sf-store-section" aria-labelledby="location-heading">
            <h2 id="location-heading">Location & contact</h2>
            <div className="sf-info-card sf-location-card">
              <div className="sf-location-details">
                <strong>{shop.name}</strong>
                {shop.address && <p>{shop.address}</p>}
                <a href={`tel:${shop.phone}`} className="sf-contact-link">
                  {shop.phone}
                </a>
              </div>
              <div className="sf-location-actions">
                {shop.mapsUrl && (
                  <a
                    href={shop.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sf-location-btn"
                  >
                    Get directions ↗
                  </a>
                )}
                <a href={`tel:${shop.phone}`} className="sf-location-btn">
                  Call salon
                </a>
              </div>
            </div>
          </section>

          <p className="sf-store-powered">
            Made simple with <strong>salonify</strong>
          </p>
        </main>

        {/* Desktop Sticky Booking Card */}
        <aside className="sf-store-sidebar" aria-label="Book appointment">
          <div className="sf-sticky-card">
            <h2>{shop.name}</h2>
            {shop.tagline && <p className="sf-venue-tagline">{shop.tagline}</p>}
            <span
              className={`sf-status-pill ${liveStatus.isOpenNow ? "open" : "closed"}`}
            >
              <span className="sf-status-dot" aria-hidden="true" />
              {liveStatus.label}
            </span>
            {shop.isOpen ? (
              <Link
                href={`/${shop.slug}/book`}
                className="sf-primary-cta"
                onPointerEnter={warmFirstService}
                onTouchStart={warmFirstService}
              >
                Book now
              </Link>
            ) : (
              <a href={`tel:${shop.phone}`} className="sf-primary-cta">
                Call to book
              </a>
            )}
            <div className="sf-sticky-divider" />
            <div className="sf-sticky-meta">
              <p>
                <strong>{shop.services.length}</strong> service
                {shop.services.length === 1 ? "" : "s"} available
              </p>
              {liveStatus.todayHours && (
                <p>Today: {liveStatus.todayHours}</p>
              )}
              {shop.address && <p>{shop.address}</p>}
              <a href={`tel:${shop.phone}`} className="sf-contact-link">
                {shop.phone}
              </a>
              {shop.mapsUrl && (
                <a
                  href={shop.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sf-maps-inline-link"
                >
                  Directions on Google Maps ↗
                </a>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Bar */}
      <footer className="sf-store-bottom">
        <div className="sf-store-bottom-info">
          <strong>
            {shop.services.length} service{shop.services.length === 1 ? "" : "s"}{" "}
            available
          </strong>
          {liveStatus.todayHours && (
            <small>{liveStatus.todayHours}</small>
          )}
        </div>
        {shop.isOpen ? (
          <Link
            href={`/${shop.slug}/book`}
            className="sf-store-bottom-cta"
            onPointerEnter={warmFirstService}
            onTouchStart={warmFirstService}
          >
            Book now
          </Link>
        ) : (
          <a href={`tel:${shop.phone}`} className="sf-store-bottom-cta">
            Call salon
          </a>
        )}
      </footer>
    </div>
  );
}
