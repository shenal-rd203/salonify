"use client";
import { useState } from "react";
export default function CancelButton({
  token,
  status,
}: {
  token: string;
  status: string;
}) {
  const [cancelled, setCancelled] = useState(status === "CANCELLED");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function cancel() {
    if (!window.confirm("Cancel this appointment?")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/bookings/cancel/${token}`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setCancelled(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (cancelled)
    return <p role="status">Your appointment has been cancelled.</p>;
  if (status === "COMPLETED" || status === "BLOCKED")
    return <p>This appointment is {status.toLowerCase()}.</p>;
  return (
    <>
      <p className="muted">
        You can cancel anytime, with no cancellation cutoff.
      </p>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy} onClick={cancel}>
        {busy ? "Cancelling…" : "Cancel appointment"}
      </button>
    </>
  );
}
