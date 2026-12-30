import { redirect } from "next/navigation";
import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { loadAdminSchedule } from "@/lib/admin-schedule-data";
import AdminDashboard from "./admin-dashboard";
import "./admin.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Salon Dashboard | Salonify",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  const shopId = await resolveAdminShop(admin);
  if (!shopId) {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <section className="admin-login-card">
            <h1>No salon assigned</h1>
            <p className="admin-muted">
              Your account is not linked to a salon yet. Contact Salonify
              support.
            </p>
          </section>
        </div>
      </div>
    );
  }

  const schedule = await loadAdminSchedule(shopId);
  if (!schedule) {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <section className="admin-login-card">
            <h1>Salon not found</h1>
          </section>
        </div>
      </div>
    );
  }

  return (
    <AdminDashboard
      initialData={schedule}
      adminUser={{
        name: admin.name,
        email: admin.email,
        role: admin.role,
      }}
    />
  );
}
