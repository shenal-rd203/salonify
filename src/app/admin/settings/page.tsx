import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { loadAdminSettings } from "@/lib/admin-settings-data";
import SettingsClient from "./settings-client";
import "../admin.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Salon Settings | Salonify",
  robots: { index: false, follow: false },
};

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ shopId?: string }>;
}) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  if (admin.role !== "OWNER" && admin.role !== "SUPER_ADMIN") {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <section className="admin-login-card">
            <h1>Access restricted</h1>
            <p className="admin-muted">
              Only salon owners can edit settings, staff, and services.
            </p>
            <Link href="/admin" className="admin-btn-primary">
              Back to Dashboard
            </Link>
          </section>
        </div>
      </div>
    );
  }

  const { shopId: requestedShopId } = await searchParams;
  if (admin.role === "SUPER_ADMIN" && !requestedShopId?.trim()) {
    redirect("/superadmin");
  }

  const shopId = await resolveAdminShop(admin, requestedShopId);
  if (!shopId) {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <section className="admin-login-card">
            <h1>{admin.role === "SUPER_ADMIN" ? "Salon not found" : "No salon assigned"}</h1>
            {admin.role === "SUPER_ADMIN" && (
              <Link href="/superadmin" className="admin-btn-primary">
                ← All Salons
              </Link>
            )}
          </section>
        </div>
      </div>
    );
  }

  const payload = await loadAdminSettings(shopId);
  if (!payload) {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <section className="admin-login-card">
            <h1>Salon not found</h1>
            {admin.role === "SUPER_ADMIN" && (
              <Link href="/superadmin" className="admin-btn-primary">
                ← All Salons
              </Link>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <SettingsClient
      initialData={payload}
      isSuperAdmin={admin.role === "SUPER_ADMIN"}
    />
  );
}
