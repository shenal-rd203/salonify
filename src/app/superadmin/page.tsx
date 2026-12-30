import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import SuperAdminConsole from "./superadmin-console";
import "../admin/admin.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Super Admin | Salonify",
  robots: { index: false, follow: false },
};

export default async function SuperAdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  if (admin.role !== "SUPER_ADMIN") {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <section className="admin-login-card">
            <h1>Super Admin Only</h1>
            <p className="admin-muted">
              Only Salonify team super-admins can view all salons.
            </p>
            <Link href="/admin" className="admin-btn-primary">
              Back to Dashboard
            </Link>
          </section>
        </div>
      </div>
    );
  }

  const shops = await prisma.shop.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      slug: true,
      name: true,
      phoneNumber: true,
      address: true,
      timeZone: true,
      createdAt: true,
      settings: { select: { isBookingOpen: true } },
      adminUsers: {
        where: { role: "OWNER", isActive: true },
        select: { email: true, name: true },
        take: 1,
      },
      _count: {
        select: {
          staff: { where: { isActive: true } },
          services: { where: { isActive: true } },
          appointments: true,
          customers: true,
        },
      },
    },
  });

  return (
    <SuperAdminConsole
      adminUser={{ name: admin.name, email: admin.email }}
      shops={shops.map((shop) => ({
        id: shop.id,
        slug: shop.slug,
        name: shop.name,
        phoneNumber: shop.phoneNumber,
        address: shop.address,
        timeZone: shop.timeZone,
        createdAt: shop.createdAt.toISOString(),
        isBookingOpen: shop.settings?.isBookingOpen ?? false,
        ownerEmail: shop.adminUsers[0]?.email ?? null,
        ownerName: shop.adminUsers[0]?.name ?? null,
        staffCount: shop._count.staff,
        serviceCount: shop._count.services,
        appointmentCount: shop._count.appointments,
        customerCount: shop._count.customers,
      }))}
    />
  );
}
