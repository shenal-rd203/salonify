import "./booking.css";

export default function Loading() {
  return (
    <div className="booking-shell">
      <main className="booking-main">
        <section className="booking-panel confirmation" role="status">
          <div className="skeleton-bar" style={{ width: "42%" }} />
          <div className="skeleton-bar" style={{ width: "74%", height: 26 }} />
          <p className="muted" style={{ marginTop: 14 }}>
            Getting the salon ready…
          </p>
        </section>
      </main>
    </div>
  );
}
