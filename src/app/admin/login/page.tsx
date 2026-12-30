import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import LoginForm from "./login-form";
import "../admin.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Salon Admin Sign In | Salonify",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  const admin = await getCurrentAdmin();
  if (admin) {
    redirect(admin.role === "SUPER_ADMIN" ? "/superadmin" : "/admin");
  }

  return (
    <div className="admin-shell">
      <div className="admin-login-wrap">
        <section className="admin-login-card">
          <p className="admin-eyebrow">SALONIFY ADMIN</p>
          <h1>Welcome back</h1>
          <p className="admin-muted">
            Sign in to manage today’s schedule, walk-ins, and online bookings.
          </p>
          <LoginForm />
        </section>
      </div>
    </div>
  );
}
