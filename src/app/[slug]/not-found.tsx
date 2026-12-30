import Link from "next/link";
import "./booking.css";

export default function NotFound() {
  return (
    <div className="booking-shell">
      <main className="booking-main">
        <section className="booking-panel confirmation">
          <p className="eyebrow">404</p>
          <h1>Salon not found</h1>
          <p className="muted">
            Please check the salon link or scan its QR code again.
          </p>
          <Link href="/" className="primary action-link">
            Back to Salonify
          </Link>
        </section>
      </main>
    </div>
  );
}
