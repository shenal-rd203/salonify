"use client";

import { useState } from "react";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Sign in failed");
      }
      // Full navigation ensures the new HttpOnly session cookie is sent on SSR without cached redirects.
      const destination =
        data.user?.role === "SUPER_ADMIN" ? "/superadmin" : "/admin";
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(destination);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <p className="admin-alert" role="alert">
          {error}
        </p>
      )}
      <label htmlFor="admin-email">Email</label>
      <input
        id="admin-email"
        type="email"
        inputMode="email"
        autoCapitalize="none"
        autoComplete="email"
        required
        placeholder="owner@demo-salon.lk"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <label htmlFor="admin-password">Password</label>
      <input
        id="admin-password"
        type="password"
        autoComplete="current-password"
        required
        placeholder="Enter your password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" className="admin-btn-primary" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
