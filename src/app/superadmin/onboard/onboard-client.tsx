"use client";

import Link from "next/link";
import { useState } from "react";

type Category = "GENTS" | "LADIES_UNISEX";
type DraftStaff = { name: string; title: string };
type DraftService = {
  name: string;
  description: string;
  imageUrl: string;
  category: Category;
  durationMins: number;
  price: number;
  staffNames: string[];
};

type OnboardResult = {
  shop: { id: string; slug: string; name: string };
  owner: { email: string; name: string };
  bookingUrl: string;
  staffCount: number;
  serviceCount: number;
};

function toSlug(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export default function OnboardClient() {
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [about, setAbout] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("+9477");
  const [address, setAddress] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");

  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");

  const [staff, setStaff] = useState<DraftStaff[]>([
    { name: "", title: "" },
    { name: "", title: "" },
  ]);
  const [services, setServices] = useState<DraftService[]>([
    {
      name: "",
      description: "",
      imageUrl: "",
      category: "GENTS",
      durationMins: 30,
      price: 1500,
      staffNames: [],
    },
  ]);

  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<OnboardResult | null>(null);

  function applyJson() {
    setError("");
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      if (parsed.shop && typeof parsed.shop === "object") {
        const s = parsed.shop as Record<string, unknown>;
        if (typeof s.name === "string") setName(s.name);
        if (typeof s.tagline === "string") setTagline(s.tagline);
        if (typeof s.about === "string") setAbout(s.about);
        if (typeof s.slug === "string") {
          setSlug(s.slug);
          setSlugEdited(true);
        }
        if (typeof s.phoneNumber === "string") setPhoneNumber(s.phoneNumber);
        if (typeof s.address === "string") setAddress(s.address);
        if (typeof s.mapsUrl === "string") setMapsUrl(s.mapsUrl);
      }
      if (parsed.owner && typeof parsed.owner === "object") {
        const o = parsed.owner as Record<string, unknown>;
        if (typeof o.name === "string") setOwnerName(o.name);
        if (typeof o.email === "string") setOwnerEmail(o.email);
        if (typeof o.password === "string") setOwnerPassword(o.password);
      }
      if (Array.isArray(parsed.staff)) {
        setStaff(
          parsed.staff.map((x) => {
            if (typeof x === "string") return { name: x, title: "" };
            const obj = x as { name?: string; title?: string };
            return {
              name: String(obj.name ?? ""),
              title: String(obj.title ?? ""),
            };
          }),
        );
      }
      if (Array.isArray(parsed.services)) {
        setServices(
          parsed.services.map((x) => {
            const svc = x as Record<string, unknown>;
            return {
              name: String(svc.name ?? ""),
              description: String(svc.description ?? ""),
              imageUrl: String(svc.imageUrl ?? ""),
              category:
                svc.category === "GENTS" ? "GENTS" : "LADIES_UNISEX",
              durationMins: Number(svc.durationMins ?? 30),
              price: Number(svc.price ?? 1500),
              staffNames: Array.isArray(svc.staffNames)
                ? svc.staffNames.map(String)
                : [],
            };
          }),
        );
      }
      setJsonOpen(false);
    } catch {
      setError("Could not parse JSON menu payload.");
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const cleanStaff = staff
        .map((s) => ({ name: s.name.trim(), title: s.title.trim() }))
        .filter((s) => s.name.length > 0);
      const cleanServices = services
        .map((svc) => ({
          ...svc,
          name: svc.name.trim(),
          description: svc.description.trim(),
          imageUrl: svc.imageUrl.trim(),
        }))
        .filter((svc) => svc.name.length > 0);

      const res = await fetch("/api/superadmin/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shop: {
            slug,
            name,
            tagline,
            about,
            phoneNumber,
            address,
            mapsUrl,
            timeZone: "Asia/Colombo",
          },
          owner: {
            name: ownerName,
            email: ownerEmail,
            password: ownerPassword,
          },
          staff: cleanStaff,
          services: cleanServices,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Onboarding failed");
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Onboarding failed");
    } finally {
      setBusy(false);
    }
  }

  const validStaffNames = staff.map((s) => s.name.trim()).filter(Boolean);

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <div className="admin-brand">
            <strong>White-Glove Salon Onboarding</strong>
            <span>3-minute Sri Lankan setup</span>
          </div>
          <div className="admin-topbar-actions">
            <Link href="/superadmin" className="admin-btn-secondary">
              ← All Salons
            </Link>
            <button
              type="button"
              className="admin-btn-secondary"
              onClick={() => setJsonOpen((v) => !v)}
            >
              {jsonOpen ? "Hide JSON Paste" : "Paste JSON Menu"}
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        {error && (
          <p className="admin-alert" role="alert">
            {error}
          </p>
        )}

        {result ? (
          <section className="onboard-card">
            <p className="admin-eyebrow">SALON CREATED</p>
            <h1>{result.shop.name} is live!</h1>
            <p className="admin-muted" style={{ fontSize: 14, lineHeight: 1.6 }}>
              URL slug: <strong>/{result.shop.slug}</strong> · Owner:{" "}
              <strong>{result.owner.email}</strong> · {result.staffCount}{" "}
              stylist{result.staffCount === 1 ? "" : "s"} ·{" "}
              {result.serviceCount} service
              {result.serviceCount === 1 ? "" : "s"}
            </p>
            <div className="onboard-result-actions">
              <Link
                href={`/admin?shopId=${encodeURIComponent(result.shop.id)}`}
                className="admin-btn-primary"
              >
                Open Salon Dashboard
              </Link>
              <a
                href={result.bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="admin-btn-secondary"
              >
                Open Booking Page ↗
              </a>
              <Link href="/superadmin" className="admin-btn-secondary">
                All Salons
              </Link>
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => {
                  setResult(null);
                  setName("");
                  setSlug("");
                  setSlugEdited(false);
                }}
              >
                Onboard Another
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit}>
            {jsonOpen && (
              <section className="onboard-card">
                <h2>Paste JSON Menu</h2>
                <p className="admin-muted">
                  Paste a structured JSON payload (from a menu photo parser or
                  quick draft) to auto-fill the form below.
                </p>
                <textarea
                  className="json-paste-box"
                  placeholder='{"shop":{"name":"...","slug":"...","phoneNumber":"+9477..."},"staff":["Kasun"],"services":[{"name":"Haircut","category":"GENTS","durationMins":30,"price":1500}]}'
                  value={jsonText}
                  onChange={(e) => setJsonText(e.target.value)}
                />
                <div style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={applyJson}
                  >
                    Apply JSON to Form
                  </button>
                </div>
              </section>
            )}

            <section className="onboard-card">
              <h2>1. Salon Profile</h2>
              <div className="inline-form-grid">
                <div className="admin-field">
                  <label htmlFor="ob-name">Salon Name</label>
                  <input
                    id="ob-name"
                    required
                    placeholder="e.g. Cinnamon Glow Studio"
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (!slugEdited) setSlug(toSlug(val));
                    }}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="ob-slug">Booking URL Slug</label>
                  <input
                    id="ob-slug"
                    required
                    placeholder="cinnamon-glow"
                    value={slug}
                    onChange={(e) => {
                      setSlugEdited(true);
                      setSlug(e.target.value);
                    }}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="ob-phone">WhatsApp / Phone</label>
                  <input
                    id="ob-phone"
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
                  <label htmlFor="ob-address">Address (optional)</label>
                  <input
                    id="ob-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="ob-maps">Google Maps URL (optional)</label>
                  <input
                    id="ob-maps"
                    type="url"
                    inputMode="url"
                    placeholder="https://maps.google.com/?q=..."
                    value={mapsUrl}
                    onChange={(e) => setMapsUrl(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="ob-tagline">Tagline (optional)</label>
                  <input
                    id="ob-tagline"
                    maxLength={80}
                    placeholder="e.g. Boutique Hair Studio"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                  />
                </div>
              </div>
              <div className="admin-field">
                <label htmlFor="ob-about">About Salon (optional)</label>
                <textarea
                  id="ob-about"
                  rows={2}
                  maxLength={1000}
                  placeholder="Short description shown on storefront"
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                />
              </div>
            </section>

            <section className="onboard-card">
              <h2>2. Owner Account</h2>
              <div className="inline-form-grid">
                <div className="admin-field">
                  <label htmlFor="ob-owner-name">Owner Name</label>
                  <input
                    id="ob-owner-name"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="ob-owner-email">Owner Email</label>
                  <input
                    id="ob-owner-email"
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="ob-owner-password">Temporary Password</label>
                  <input
                    id="ob-owner-password"
                    type="password"
                    minLength={8}
                    required
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                  />
                </div>
              </div>
            </section>

            <section className="onboard-card">
              <div className="hours-row-head" style={{ marginBottom: 10 }}>
                <h2 style={{ margin: 0 }}>3. Stylists</h2>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() =>
                    setStaff((prev) => [...prev, { name: "", title: "" }])
                  }
                >
                  + Add Stylist
                </button>
              </div>
              {staff.map((s, idx) => (
                <div key={idx} className="onboard-item-row">
                  <div className="inline-form-grid">
                    <input
                      className="admin-input"
                      placeholder={`Stylist ${idx + 1} name`}
                      aria-label={`Stylist ${idx + 1} name`}
                      value={s.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStaff((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, name: val } : row,
                          ),
                        );
                      }}
                    />
                    <input
                      className="admin-input"
                      placeholder="Role / title (optional)"
                      aria-label={`Stylist ${idx + 1} title`}
                      value={s.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStaff((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, title: val } : row,
                          ),
                        );
                      }}
                    />
                  </div>
                  {staff.length > 1 && (
                    <div>
                      <button
                        type="button"
                        className="admin-btn-danger"
                        onClick={() =>
                          setStaff((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </section>

            <section className="onboard-card">
              <div className="hours-row-head" style={{ marginBottom: 10 }}>
                <h2 style={{ margin: 0 }}>4. Services & Prices (LKR)</h2>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() =>
                    setServices((prev) => [
                      ...prev,
                      {
                        name: "",
                        description: "",
                        imageUrl: "",
                        category: "GENTS",
                        durationMins: 30,
                        price: 1500,
                        staffNames: [],
                      },
                    ])
                  }
                >
                  + Add Service
                </button>
              </div>
              {services.map((svc, idx) => (
                <div key={idx} className="onboard-item-row">
                  <div className="inline-form-grid">
                    <div className="admin-field">
                      <label>Service {idx + 1} Name</label>
                      <input
                        aria-label={`Service ${idx + 1} name`}
                        placeholder="e.g. Classic Cut"
                        value={svc.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setServices((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, name: val } : r,
                            ),
                          );
                        }}
                      />
                    </div>
                    <div className="admin-field">
                      <label>Category</label>
                      <select
                        aria-label={`Service ${idx + 1} category`}
                        value={svc.category}
                        onChange={(e) => {
                          const val = e.target.value as Category;
                          setServices((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, category: val } : r,
                            ),
                          );
                        }}
                      >
                        <option value="GENTS">Gents</option>
                        <option value="LADIES_UNISEX">Ladies / Unisex</option>
                      </select>
                    </div>
                    <div className="admin-field">
                      <label>Duration (mins)</label>
                      <input
                        type="number"
                        min={5}
                        max={480}
                        aria-label={`Service ${idx + 1} duration`}
                        value={svc.durationMins}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setServices((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, durationMins: val } : r,
                            ),
                          );
                        }}
                      />
                    </div>
                    <div className="admin-field">
                      <label>Price (LKR)</label>
                      <input
                        type="number"
                        min={0}
                        aria-label={`Service ${idx + 1} price`}
                        value={svc.price}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setServices((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, price: val } : r,
                            ),
                          );
                        }}
                      />
                    </div>
                  </div>
                  <div className="inline-form-grid">
                    <div className="admin-field">
                      <label>Description (optional)</label>
                      <input
                        aria-label={`Service ${idx + 1} description`}
                        placeholder="Short service summary"
                        value={svc.description}
                        onChange={(e) => {
                          const val = e.target.value;
                          setServices((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, description: val } : r,
                            ),
                          );
                        }}
                      />
                    </div>
                    <div className="admin-field">
                      <label>Image URL (optional)</label>
                      <input
                        type="url"
                        inputMode="url"
                        aria-label={`Service ${idx + 1} image URL`}
                        placeholder="https://..."
                        value={svc.imageUrl}
                        onChange={(e) => {
                          const val = e.target.value;
                          setServices((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, imageUrl: val } : r,
                            ),
                          );
                        }}
                      />
                    </div>
                  </div>
                  {validStaffNames.length > 0 && (
                    <div className="matrix-row">
                      <span className="admin-muted">
                        Stylists (leave blank for all):
                      </span>
                      {validStaffNames.map((stName) => {
                        const checked = svc.staffNames.includes(stName);
                        return (
                          <button
                            key={stName}
                            type="button"
                            className="admin-pill"
                            aria-pressed={checked}
                            onClick={() =>
                              setServices((prev) =>
                                prev.map((r, i) => {
                                  if (i !== idx) return r;
                                  return {
                                    ...r,
                                    staffNames: checked
                                      ? r.staffNames.filter((n) => n !== stName)
                                      : [...r.staffNames, stName],
                                  };
                                }),
                              )
                            }
                          >
                            {stName}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {services.length > 1 && (
                    <div>
                      <button
                        type="button"
                        className="admin-btn-danger"
                        onClick={() =>
                          setServices((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        Remove Service
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </section>

            <button
              type="submit"
              className="admin-btn-primary admin-submit-btn"
              disabled={busy}
            >
              {busy ? "Creating Salon…" : "Create Salon"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
