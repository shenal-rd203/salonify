"use client";

import {
  AnimatePresence,
  MotionConfig,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
} from "motion/react";
import Link from "next/link";
import { useRef, useState } from "react";

const EASE_EXPO = [0.16, 1, 0.3, 1] as const;
const ENTRANCE = { duration: 0.75, ease: EASE_EXPO };
const VIEWPORT = {
  once: true,
  amount: 0.15,
  margin: "0px 0px -15% 0px" as const,
};

const SLOT_OPTIONS = ["9:00", "10:00", "10:30", "11:00"] as const;

const COMPARISON_ROWS = [
  {
    dimension: "Pricing",
    global: "USD fees + commissions",
    salonify: "Flat LKR subscription, 0% commissions",
    highlight: true,
  },
  {
    dimension: "Checkout",
    global: "App install & passwords",
    salonify: "Zero-login mobile link (Name + 07X)",
    highlight: false,
  },
  {
    dimension: "Phone & Walk-ins",
    global: "Online-only calendars",
    salonify: "Hybrid timeline with 5-sec Quick Add",
    highlight: false,
  },
  {
    dimension: "Notifications",
    global: "Expensive SMS",
    salonify: "Automated WhatsApp alerts & 2h reminders",
    highlight: false,
  },
] as const;

function SalonifyMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="sf-mark"
    >
      <path
        d="M17.8 4.2c-3.9-1.4-8.4.4-9.8 4.2-.8 2.1-.4 4.4.9 6.1l5.2 1.9c1.1.4 1.6 1.6 1.2 2.7-.4 1.1-1.6 1.6-2.7 1.2l-5.6-2.1c-.6 2.1-.1 4.4 1.6 6 2.9 2.7 7.6 2.7 10.6-.1 1.7-1.6 2.6-3.9 2.4-6.2-.2-2.4-1.6-4.4-3.7-5.3l-5.2-1.9c-1.1-.4-1.6-1.6-1.2-2.7.4-1.1 1.6-1.6 2.7-1.2l5.2 1.9c.7-1.6.1-3.8-1.6-4.7Z"
        fill="#C25E4C"
      />
      <path
        d="M14.1 16.4 8.9 14.5c-.2-.2-.3-.4-.4-.6 1.2-.2 2.6-.1 4 .4l5.2 1.9c1.1.4 2 1.2 2.6 2.2-.8-.3-1.6-.6-2.5-.9l-3.7-1.1Z"
        fill="#A94D3C"
        opacity="0.7"
      />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.5 14.4 9l6.6 2.4-6.6 2.4L12 20.5l-2.4-6.7L3 11.4 9.6 9 12 2.5Z" />
      <path d="M19 3.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" opacity="0.75" />
    </svg>
  );
}

function ArrowIcon() {
  return (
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
      className="sf-arrow-icon"
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function MagneticCtaButton({
  href,
  external,
  children,
  className,
}: {
  href: string;
  external?: boolean;
  children: React.ReactNode;
  className: string;
}) {
  const ref = useRef<HTMLAnchorElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 220, damping: 18, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 220, damping: 18, mass: 0.4 });

  function handlePointerMove(e: React.PointerEvent<HTMLAnchorElement>) {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = e.clientX - (rect.left + rect.width / 2);
    const relY = e.clientY - (rect.top + rect.height / 2);
    x.set(Math.max(-6, Math.min(6, relX * 0.14)));
    y.set(Math.max(-4, Math.min(4, relY * 0.18)));
  }

  function handlePointerLeave() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.a
      ref={ref}
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className={className}
      style={{ x: springX, y: springY }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      whileTap={{ scale: 0.97 }}
    >
      {children}
    </motion.a>
  );
}

function PillarCardOne() {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.25 });

  return (
    <motion.article
      ref={ref}
      className="sf-pillar-card"
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT}
      transition={{ ...ENTRANCE, delay: 0.1 }}
    >
      <div className="sf-mini-stage" aria-hidden="true">
        <div className="sf-mini-bio-card">
          <div className="sf-mini-bio-top">
            <span className="sf-mini-ig-badge">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <defs>
                  <linearGradient id="sf-ig-grad" x1="0" y1="24" x2="24" y2="0">
                    <stop offset="0%" stopColor="#F58529" />
                    <stop offset="50%" stopColor="#DD2A7B" />
                    <stop offset="100%" stopColor="#8134AF" />
                  </linearGradient>
                </defs>
                <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#sf-ig-grad)" />
                <circle cx="12" cy="12" r="4.2" stroke="#FFFFFF" strokeWidth="1.8" />
                <circle cx="17.4" cy="6.6" r="1.2" fill="#FFFFFF" />
              </svg>
            </span>
            <span className="sf-mini-bio-lines">
              <span className="sf-mini-line strong" />
              <span className="sf-mini-line short" />
            </span>
          </div>
          <motion.div
            className="sf-mini-link-pill"
            animate={
              inView
                ? {
                    scale: [1, 1.06, 1],
                    boxShadow: [
                      "0 0 0 0px rgba(194, 94, 76, 0)",
                      "0 0 0 4px rgba(194, 94, 76, 0.24)",
                      "0 0 0 0px rgba(194, 94, 76, 0)",
                    ],
                  }
                : { scale: 1 }
            }
            transition={{ duration: 0.9, delay: 0.45, ease: EASE_EXPO }}
          >
            salonify.lk/your-salon
          </motion.div>
        </div>
      </div>
      <div className="sf-pillar-copy">
        <h3>1. Instant zero-login booking link</h3>
        <p>
          Clients book from your bio in seconds. No apps, no passwords—just Name
          &amp; Sri Lankan mobile number.
        </p>
      </div>
    </motion.article>
  );
}

function PillarCardTwo() {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.25 });

  return (
    <motion.article
      ref={ref}
      className="sf-pillar-card"
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT}
      transition={{ ...ENTRANCE, delay: 0.25 }}
    >
      <div className="sf-mini-stage" aria-hidden="true">
        <div className="sf-mini-timeline">
          <div className="sf-mini-slot done">
            <span className="sf-mini-slot-dot" />
            <span>
              <strong>10:00 AM</strong>
              <small>Kavinda · Haircut</small>
            </span>
            <span className="sf-mini-slot-tag">Web</span>
          </div>
          <motion.div
            className="sf-mini-slot walkin"
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={
              inView
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: 0, y: 8, scale: 0.96 }
            }
            transition={{ duration: 0.55, delay: 0.65, ease: EASE_EXPO }}
          >
            <span className="sf-mini-slot-dot walkin" />
            <span>
              <strong>11:15 AM</strong>
              <small>Walk-In · Beard Trim</small>
            </span>
            <span className="sf-mini-slot-tag inchair">In Chair</span>
          </motion.div>
          <motion.span
            className="sf-mini-quick-fab"
            animate={
              inView
                ? {
                    scale: [1, 1.07, 1],
                    boxShadow: [
                      "0 2px 6px rgba(13, 15, 23, 0.16)",
                      "0 0 0 5px rgba(194, 94, 76, 0.28)",
                      "0 2px 6px rgba(13, 15, 23, 0.16)",
                    ],
                  }
                : { scale: 1 }
            }
            transition={{ duration: 0.7, delay: 0.42, ease: EASE_EXPO }}
          >
            + Quick Add
          </motion.span>
        </div>
      </div>
      <div className="sf-pillar-copy">
        <h3>2. Five-second Quick Add controls</h3>
        <p>
          Instantly record phone calls, walk-ins, and staff breaks so online
          slots never double-book.
        </p>
      </div>
    </motion.article>
  );
}

function PillarCardThree() {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.25 });

  return (
    <motion.article
      ref={ref}
      className="sf-pillar-card"
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT}
      transition={{ ...ENTRANCE, delay: 0.4 }}
    >
      <div className="sf-mini-stage" aria-hidden="true">
        <motion.div
          className="sf-mini-wa-card"
          initial={{ opacity: 0, y: -8 }}
          animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: -8 }}
          transition={{ duration: 0.55, delay: 0.55, ease: EASE_EXPO }}
        >
          <div className="sf-mini-wa-head">
            <span className="sf-mini-wa-icon">✓</span>
            <strong>Booking Confirmed</strong>
          </div>
          <p>Today · 10:00 AM with Kasun</p>
          <motion.div
            className="sf-mini-wa-actions"
            initial={{ opacity: 0 }}
            animate={inView ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.45, delay: 0.85, ease: EASE_EXPO }}
          >
            <span>Reschedule</span>
            <span className="alt">Directions</span>
          </motion.div>
        </motion.div>
      </div>
      <div className="sf-pillar-copy">
        <h3>3. Auto WhatsApp confirmations &amp; reminders</h3>
        <p>
          Clients receive automated confirmations and 2-hour reminders—no SMS
          costs, zero no-shows.
        </p>
      </div>
    </motion.article>
  );
}

function PricingHighlight({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });

  return (
    <motion.span
      ref={ref}
      className="sf-compare-highlight"
      animate={
        inView
          ? {
              scale: [1, 1.03, 1],
              backgroundColor: [
                "rgba(252, 238, 235, 0)",
                "rgba(252, 238, 235, 1)",
                "rgba(252, 238, 235, 0.55)",
              ],
            }
          : { scale: 1, backgroundColor: "rgba(252, 238, 235, 0)" }
      }
      transition={{ duration: 0.95, delay: 0.3, ease: EASE_EXPO }}
    >
      <strong>salonify:</strong> {text}
    </motion.span>
  );
}

export default function LandingPage({
  whatsappPilotHref,
  hasWhatsappOnboard,
}: {
  whatsappPilotHref: string;
  hasWhatsappOnboard: boolean;
}) {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string>("10:00");

  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrolled(latest > 60);
  });

  const externalProps = hasWhatsappOnboard
    ? { target: "_blank" as const, rel: "noopener noreferrer" }
    : {};

  return (
    <MotionConfig reducedMotion="user">
      <div className="sf-page">
        {/* Sticky Navigation */}
        <header className={`sf-nav ${scrolled ? "scrolled" : ""}`}>
          <div className="sf-nav-inner">
            <Link href="/" className="sf-brand" onClick={() => setMenuOpen(false)}>
              <SalonifyMark size={24} />
              <span>salonify</span>
            </Link>

            <nav className="sf-nav-links" aria-label="Primary navigation">
              <a href="#how-it-works">How it works</a>
              <a href="#why-local">Why local</a>
              <a href="#pilot">Pilot setup</a>
            </nav>

            <div className="sf-nav-actions">
              <Link href="/admin/login" className="sf-nav-ghost-link">
                Salon Admin
              </Link>
              <button
                type="button"
                className="sf-hamburger"
                aria-label="Toggle navigation"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <span className={menuOpen ? "open" : ""} />
              </button>
              <a
                href={whatsappPilotHref}
                {...externalProps}
                className="sf-btn-primary sf-nav-cta"
              >
                Create Link
              </a>
            </div>
          </div>

          <AnimatePresence>
            {menuOpen && (
              <motion.nav
                className="sf-mobile-menu"
                aria-label="Mobile navigation"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: EASE_EXPO }}
              >
                <a href="#how-it-works" onClick={() => setMenuOpen(false)}>
                  How it works
                </a>
                <a href="#why-local" onClick={() => setMenuOpen(false)}>
                  Why local
                </a>
                <a href="#pilot" onClick={() => setMenuOpen(false)}>
                  Pilot setup
                </a>
                <Link href="/demo-salon" onClick={() => setMenuOpen(false)}>
                  Explore Live Demo
                </Link>
                <Link href="/admin/login" onClick={() => setMenuOpen(false)}>
                  Salon Admin Login
                </Link>
              </motion.nav>
            )}
          </AnimatePresence>
        </header>

        <main>
          {/* Hero Section */}
          <section className="sf-hero">
            <div className="sf-container sf-hero-inner">
              <div className="sf-hero-copy">
                {/* Stage 1: Badge */}
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...ENTRANCE, delay: 0.1 }}
                >
                  {/* <span className="sf-hero-badge">
                    <span>FOR SRI LANKAN SALONS · 0% FEES</span>
                  </span> */}
                </motion.div>

                {/* Stage 2: Headline clip-path reveal */}
                <motion.h1
                  initial={{
                    opacity: 0,
                    y: 18,
                    clipPath: "inset(0 0 100% 0)",
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    clipPath: "inset(0 0 0% 0)",
                  }}
                  transition={{ ...ENTRANCE, delay: 0.2 }}
                >
                  Your salon’s instant
                  <br />
                  booking link.
                  <br />
                  Walk-ins in five seconds.
                </motion.h1>

                {/* Stage 3: Subtitle + CTAs */}
                <motion.p
                  className="sf-lead"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...ENTRANCE, delay: 0.35 }}
                >
                  Clients book in 3 taps. No apps & no logins. Manage online
                  bookings, calls, and walk-ins on one timeline.
                </motion.p>

                <motion.div
                  className="sf-hero-cta"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...ENTRANCE, delay: 0.43 }}
                >
                  <motion.a
                    href={whatsappPilotHref}
                    {...externalProps}
                    className="sf-btn-primary sf-hero-primary"
                    whileTap={{ scale: 0.97 }}
                  >
                    <span>Build Your Salon Link (30 Days Free)</span>
                    <ArrowIcon />
                  </motion.a>
                  <Link href="/demo-salon" className="sf-hero-secondary">
                    Explore Live Demo
                  </Link>
                </motion.div>
              </div>

              {/* Stage 4: Product Mockups */}
              <div className="sf-mockup-stage" aria-label="Product preview">
                {/* Mobile Storefront Mockup */}
                <motion.div
                  className="sf-mockup-frame"
                  initial={{ opacity: 0, y: 40, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ ...ENTRANCE, delay: 0.45 }}
                >
                  <div className="sf-mockup-label">
                    Your Custom Booking Storefront
                  </div>
                  <div className="sf-phone-shell">
                    <div className="sf-phone-screen">
                      <div className="sf-phone-statusbar" aria-hidden="true">
                        <span>9:41</span>
                        <span className="sf-phone-island" />
                        <span className="sf-phone-signals">
                          <span className="sf-signal-bars">
                            <i />
                            <i />
                            <i />
                            <i />
                          </span>
                          <span className="sf-battery" />
                        </span>
                      </div>

                      <div className="sf-mock-salon-row">
                        <span className="sf-mock-avatar" aria-hidden="true">
                          SC
                        </span>
                        <div className="sf-mock-salon-meta">
                          <strong>Studio Colombo Hair</strong>
                          <span>salonify.lk/studio-colombo</span>
                        </div>
                      </div>

                      <div className="sf-mock-service">
                        <div>
                          <strong>Gents Classic Haircut</strong>
                          <small>30 min · Kasun</small>
                        </div>
                        <strong>Rs. 1,500</strong>
                      </div>

                      <div className="sf-mock-picker-label">
                        3-tap slot picker
                      </div>
                      <div
                        className="sf-mock-slots"
                        role="group"
                        aria-label="Preview time slots"
                      >
                        {SLOT_OPTIONS.map((t) => (
                          <button
                            key={t}
                            type="button"
                            className={selectedSlot === t ? "selected" : ""}
                            aria-pressed={selectedSlot === t}
                            onClick={() => setSelectedSlot(t)}
                          >
                            {t}
                          </button>
                        ))}
                      </div>

                      <div className="sf-mock-input">Kavinda Silva</div>
                      <div className="sf-mock-input">077 123 4567</div>
                      <div className="sf-mock-submit">Confirm Booking</div>
                    </div>
                  </div>
                </motion.div>

                {/* Tablet Admin Timeline Mockup */}
                <motion.div
                  className="sf-mockup-frame"
                  initial={{ opacity: 0, y: 40, x: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
                  transition={{ ...ENTRANCE, delay: 0.6 }}
                >
                  <div className="sf-mockup-label">Your Daily Admin Timeline</div>
                  <div className="sf-tablet-shell">
                    <div className="sf-tablet-screen">
                      <div className="sf-tablet-head">
                        <span className="sf-mock-pill open">Online: Open</span>
                        <span className="sf-mock-pill warn">+15m Delay</span>
                      </div>

                      <div className="sf-tablet-row completed">
                        <div className="sf-tablet-row-info">
                          <strong>10:00 AM – 10:30 AM</strong>
                          <span>Kavinda Silva · Gents Classic Haircut</span>
                        </div>
                        <span className="sf-mock-status done">Completed</span>
                      </div>

                      <div className="sf-tablet-row inchair">
                        <div className="sf-tablet-row-info">
                          <strong>11:15 AM – 11:45 AM</strong>
                          <span>Walk-In · Beard Trim</span>
                        </div>
                        <span className="sf-mock-status inchair">In Chair</span>
                      </div>

                      <div className="sf-tablet-row booked">
                        <div className="sf-tablet-row-info">
                          <strong>12:00 PM – 12:45 PM</strong>
                          <span>Nimal Perera · Wash &amp; Blowdry</span>
                        </div>
                        <span className="sf-mock-status booked">Booked</span>
                      </div>

                      <div className="sf-tablet-fab-row">
                        <motion.span
                          className="sf-tablet-fab"
                          animate={{
                            boxShadow: [
                              "0 4px 12px rgba(13, 15, 23, 0.16)",
                              "0 4px 18px rgba(194, 94, 76, 0.42)",
                              "0 4px 12px rgba(13, 15, 23, 0.16)",
                            ],
                          }}
                          transition={{
                            duration: 2.2,
                            delay: 1.15,
                            repeat: 1,
                            ease: EASE_EXPO,
                          }}
                        >
                          + Quick Add
                        </motion.span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>

              <motion.div
                className="sf-hero-footnote"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...ENTRANCE, delay: 0.72 }}
              >
                <span>
                  Background WhatsApp confirmations &amp; 2h reminders keep
                  clients updated.
                </span>
              </motion.div>
            </div>
          </section>

          {/* Section 2: Core Pillars */}
          <section id="how-it-works" className="sf-section-band">
            <div className="sf-container">
              <div className="sf-surface-panel">
                <motion.div
                  className="sf-panel-head"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={VIEWPORT}
                  transition={ENTRANCE}
                >
                  <h2>
                    Your own booking link. One calendar for everything.
                  </h2>
                  <p className="sf-section-sub">
                    Designed for 2–4 chair salons handling online bookings,
                    phone calls, and walk-ins side by side.
                  </p>
                </motion.div>

                <div className="sf-pillar-list">
                  <PillarCardOne />
                  <PillarCardTwo />
                  <PillarCardThree />
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: Comparison */}
          <section id="why-local" className="sf-section-band">
            <div className="sf-container">
              <div className="sf-surface-panel">
                <motion.div
                  className="sf-panel-head"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={VIEWPORT}
                  transition={{ ...ENTRANCE, delay: 0.1 }}
                >
                  <h2>Built for local realities, not USD commissions.</h2>
                  <p className="sf-section-sub">
                    Tailored for Sri Lankan studios instead of complex global
                    software.
                  </p>
                </motion.div>

                <div className="sf-compare-grid">
                  {COMPARISON_ROWS.map((row, idx) => (
                    <motion.article
                      key={row.dimension}
                      className="sf-compare-card"
                      initial={{ opacity: 0, y: 16 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={VIEWPORT}
                      transition={{ ...ENTRANCE, delay: idx * 0.12 }}
                    >
                      <h3>{row.dimension}</h3>
                      <p className="sf-compare-global">
                        <span>Global:</span> {row.global}
                      </p>
                      <p className="sf-compare-local">
                        {row.highlight ? (
                          <PricingHighlight text={row.salonify} />
                        ) : (
                          <span>
                            <strong>salonify:</strong> {row.salonify}
                          </span>
                        )}
                      </p>
                    </motion.article>
                  ))}
                </div>

                {/* Section 4: Ghost Trial CTA inside bottom panel matching mockup */}
                <motion.div
                  id="pilot"
                  className="sf-pilot-card"
                  initial={{
                    opacity: 0,
                    scale: 0.98,
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0)",
                  }}
                  whileInView={{
                    opacity: 1,
                    scale: 1,
                    boxShadow:
                      "inset 0 1px 0 rgba(255,255,255,0.14), 0 20px 44px rgba(13,15,23,0.18)",
                  }}
                  viewport={VIEWPORT}
                  transition={ENTRANCE}
                >
                  <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={VIEWPORT}
                    transition={{ ...ENTRANCE, delay: 0.2 }}
                    className="sf-pilot-inner"
                  >
                    <span className="sf-pilot-badge">30-DAY GHOST TRIAL</span>
                    <h2>Keep your paper diary while you test it risk-free.</h2>
                    <p>
                      Send a photo of your price board on WhatsApp. We configure
                      your storefront and schedule in 3 minutes.
                    </p>
                    <div className="sf-pilot-actions">
                      <MagneticCtaButton
                        href={whatsappPilotHref}
                        external={hasWhatsappOnboard}
                        className="sf-btn-primary sf-pilot-primary"
                      >
                        <span>Create Your Salon Link Free</span>
                        <ArrowIcon />
                      </MagneticCtaButton>
                      <Link href="/admin/login" className="sf-pilot-secondary">
                        Explore Demo Dashboard
                      </Link>
                    </div>
                  </motion.div>
                </motion.div>
              </div>
            </div>
          </section>
        </main>

        {/* Footer */}
        <footer className="sf-footer">
          <div className="sf-container sf-footer-inner">
            <Link href="/" className="sf-brand sf-footer-brand">
              <SalonifyMark size={22} />
              <span>salonify</span>
            </Link>
            <p className="sf-footer-tag">
              Your salon’s instant booking link &amp; schedule. Built for Sri
              Lanka.
            </p>
            <div className="sf-footer-links">
              <a href="#how-it-works">Features</a>
              <span aria-hidden="true">·</span>
              <a href="#why-local">Pricing</a>
              <span aria-hidden="true">·</span>
              <Link href="/demo-salon">Demo</Link>
              <span aria-hidden="true">·</span>
              <Link href="/admin/login">Admin</Link>
              <span aria-hidden="true">·</span>
              <Link href="/api/health">Status</Link>
            </div>
            <p className="sf-footer-copy">
              © 2026 salonify · Designed and built in Sri Lanka
            </p>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
