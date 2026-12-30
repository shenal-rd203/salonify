import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import OnboardClient from "./onboard-client";
import "../../admin/admin.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Onboard Salon | Salonify",
  robots: { index: false, follow: false },
};

export default async function OnboardSalonPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  if (admin.role !== "SUPER_ADMIN") {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <section className="admin-login-card">
            <h1>Super Admin Only</h1>
            <p className="admin-muted">
              Only Salonify team super-admins can onboard new salons.
            </p>
            <Link href="/admin" className="admin-btn-primary">
              Back to Dashboard
            </Link>
          </section>
        </div>
      </div>
    );
  }

  return <OnboardClient />;
}
