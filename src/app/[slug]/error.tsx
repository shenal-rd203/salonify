"use client";

import "./booking.css";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="booking-shell">
      <main className="booking-main">
        <section className="booking-panel confirmation">
          <p className="eyebrow">SOMETHING WENT WRONG</p>
          <h1>We couldn’t load this salon</h1>
          <p className="muted">Please try again in a moment.</p>
          <button type="button" className="primary" onClick={reset}>
            Try again
          </button>
        </section>
      </main>
    </div>
  );
}
