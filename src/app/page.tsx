import Link from "next/link";
import "./landing.css";

const onboardWa = process.env.NEXT_PUBLIC_ONBOARD_WHATSAPP?.replace(/\D/g, "");
const whatsappPilotHref = onboardWa
  ? `https://wa.me/${onboardWa}?text=${encodeURIComponent("Hi Salonify, I'd like to set up a free 30-day pilot for my salon.")}`
  : "/demo-salon";

export default function Home() {
  return (
    <div className="sf-page">
      <header className="sf-nav">
        <div className="sf-nav-inner">
          <Link href="/" className="sf-wordmark">
            salonify
          </Link>
          <nav className="sf-nav-links" aria-label="Primary navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#why-local">Why local</a>
            <a href="#pilot">Pilot setup</a>
          </nav>
          <div className="sf-nav-actions">
            <Link href="/demo-salon" className="sf-btn-secondary">
              Try Demo
            </Link>
            <Link href="/admin/login" className="sf-btn-primary">
              Salon Admin
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="sf-hero">
          <div className="sf-container">
            <p className="sf-eyebrow">Built for Sri Lankan salons</p>
            <h1>Bookings on WhatsApp. Walk-ins in five seconds.</h1>
            <p className="sf-lead">
              A zero-login link-in-bio booking storefront for your clients,
              automated WhatsApp confirmations and 2-hour reminders, and one
              real-time schedule for online bookings, phone calls, and walk-ins.
              Flat LKR pricing with 0% commission.
            </p>
            <div className="sf-hero-cta">
              <Link href="/demo-salon" className="sf-btn-primary">
                Try Live Demo →
              </Link>
              <Link href="/admin/login" className="sf-btn-secondary">
                Open Admin Dashboard
              </Link>
            </div>

            <div className="preview-stage" aria-label="Product interface preview">
              <div className="preview-card">
                <div className="preview-label">Client Storefront</div>
                <div className="preview-head">
                  <strong>Studio Colombo Hair</strong>
                  <span className="preview-pill">Open now</span>
                </div>
                <div className="preview-service">
                  <span>
                    <strong>Gents Classic Haircut</strong>
                    <small>30 min · Kasun Perera</small>
                  </span>
                  <strong>Rs. 1,500</strong>
                </div>
                <div className="preview-input">077 123 4567 · Kavinda Silva</div>
                <div className="preview-submit">Confirm booking</div>
              </div>

              <div className="preview-card">
                <div className="preview-label">Receptionist Timeline</div>
                <div className="preview-head">
                  <span className="preview-pill">Online: Open</span>
                  <span className="preview-pill-warn">+15m Delay</span>
                </div>
                <div className="preview-row">
                  <div className="preview-row-top">
                    <strong>10:00 AM – 10:30 AM</strong>
                    <span className="preview-tag">WEB</span>
                  </div>
                  <div>Kavinda Silva · Gents Classic Haircut · Kasun</div>
                </div>
                <div className="preview-row walkin">
                  <div className="preview-row-top">
                    <strong>10:30 AM – 11:15 AM</strong>
                    <span className="preview-tag inchair">IN CHAIR</span>
                  </div>
                  <div>Walk-In · Ladies Wash & Blowdry · Nadeesha</div>
                </div>
                <div className="preview-fab-bar">
                  <span className="preview-fab">+ Quick Add</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="sf-section sf-section-white">
          <div className="sf-container">
            <h2>One schedule for every client at your door.</h2>
            <p className="sf-section-sub">
              Designed for busy 2–4 chair studios running phone calls, DMs, and
              walk-ins side by side.
            </p>
            <div className="sf-grid-3">
              <article className="sf-card">
                <span className="sf-step-num">1</span>
                <h3>Zero-login booking link</h3>
                <p>
                  Share your link in Instagram bio and WhatsApp Business.
                  Clients pick services, auto-skip single stylists, and book
                  with just their name and Sri Lankan mobile number.
                </p>
              </article>
              <article className="sf-card">
                <span className="sf-step-num">2</span>
                <h3>5-second Quick Add & controls</h3>
                <p>
                  Log phone calls, walk-ins, and breaks in one tap. Toggle
                  who’s in today, pause online bookings during power cuts, or
                  shift remaining slots forward by +15m or +30m.
                </p>
              </article>
              <article className="sf-card">
                <span className="sf-step-num">3</span>
                <h3>WhatsApp loop that cuts no-shows</h3>
                <p>
                  Clients receive instant confirmation, a 2-hour reminder, delay
                  alerts, and a private self-service link to reschedule or
                  cancel before your cutoff window.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section id="why-local" className="sf-section">
          <div className="sf-container">
            <h2>Built for local realities, not USD commissions.</h2>
            <p className="sf-section-sub">
              Global platforms add international fees, app downloads, and heavy
              desktop setup. Salonify stays fast and flat-rate.
            </p>
            <div className="compare-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Dimension</th>
                    <th>Global Platforms</th>
                    <th>Salonify</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Pricing</td>
                    <td data-label="Global Platforms">
                      USD subscriptions + booking commissions
                    </td>
                    <td data-label="Salonify">
                      Flat LKR subscription, 0% commission
                    </td>
                  </tr>
                  <tr>
                    <td>Reminders</td>
                    <td data-label="Global Platforms">
                      Paid international SMS or app push
                    </td>
                    <td data-label="Salonify">
                      Automated WhatsApp confirmations & 2h reminders
                    </td>
                  </tr>
                  <tr>
                    <td>Checkout</td>
                    <td data-label="Global Platforms">
                      App install, account & password required
                    </td>
                    <td data-label="Salonify">
                      Zero-login mobile web (Name + 07X / +94 7X)
                    </td>
                  </tr>
                  <tr>
                    <td>Phone & Walk-ins</td>
                    <td data-label="Global Platforms">
                      Online-first calendars that break on rush hours
                    </td>
                    <td data-label="Salonify">
                      Hybrid timeline with 5-second + Quick Add
                    </td>
                  </tr>
                  <tr>
                    <td>Onboarding</td>
                    <td data-label="Global Platforms">
                      Hours of desktop form configuration
                    </td>
                    <td data-label="Salonify">
                      3-minute white-glove setup from your price list
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="pilot" className="sf-section sf-section-white">
          <div className="sf-container">
            <div className="sf-pilot-band">
              <p className="sf-eyebrow" style={{ color: "#a3a3a0", margin: 0 }}>
                30-Day Ghost Trial
              </p>
              <h2>Keep your paper diary while you test it risk-free.</h2>
              <p>
                Send a photo of your price board on WhatsApp. We configure your
                storefront, stylists, and split lunch hours in under 3 minutes
                so you can start accepting bookings the same day.
              </p>
              <div className="sf-hero-cta" style={{ marginBottom: 0 }}>
                <a
                  href={whatsappPilotHref}
                  target={onboardWa ? "_blank" : undefined}
                  rel={onboardWa ? "noopener noreferrer" : undefined}
                  className="sf-btn-light"
                >
                  {onboardWa ? "Start Pilot on WhatsApp" : "Explore Demo Storefront"}
                </a>
                <Link href="/admin/login" className="sf-btn-outline-light">
                  Salon Admin Login
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="sf-footer">
        <div className="sf-footer-inner">
          <span>
            <strong>salonify</strong> · WhatsApp-first salon booking for Sri Lanka
          </span>
          <div className="sf-footer-links">
            <Link href="/demo-salon">Demo Storefront</Link>
            <Link href="/admin/login">Salon Admin</Link>
            <Link href="/api/health">System Status</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
