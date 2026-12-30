import { notFound } from "next/navigation";
import { canModifyAppointment } from "@/lib/booking-manage";
import { prisma } from "@/lib/prisma";
import { localDate, shopTimeZone } from "@/lib/shop-time";
import ManageClient from "./manage-client";
import "../../[slug]/booking.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Manage appointment | Salonify",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default async function ManagePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();

  const appointment = await prisma.appointment.findUnique({
    where: { manageToken: token },
    select: {
      id: true,
      status: true,
      startTime: true,
      endTime: true,
      totalPrice: true,
      notes: true,
      clientName: true,
      staffId: true,
      shop: {
        select: {
          slug: true,
          name: true,
          phoneNumber: true,
          address: true,
          mapsUrl: true,
          timeZone: true,
          settings: {
            select: {
              cancelCutoffMins: true,
              maxAdvanceDays: true,
              isBookingOpen: true,
            },
          },
          staff: {
            where: { isActive: true },
            orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
            select: {
              id: true,
              name: true,
              services: { select: { serviceId: true } },
            },
          },
        },
      },
      staff: { select: { id: true, name: true } },
      services: {
        select: {
          serviceId: true,
          service: { select: { name: true, durationMins: true } },
        },
      },
    },
  });
  if (!appointment) notFound();

  const timeZone = shopTimeZone(appointment.shop.slug, appointment.shop.timeZone);
  const today = localDate(new Date(), timeZone);
  const serviceIds = appointment.services.map((s) => s.serviceId);
  const eligibleStaff = appointment.shop.staff
    .filter((s) =>
      serviceIds.every((id) => s.services.some((svc) => svc.serviceId === id)),
    )
    .map((s) => ({ id: s.id, name: s.name }));

  const cutoffMins = appointment.shop.settings?.cancelCutoffMins ?? 60;
  const modifyCheck = canModifyAppointment(
    appointment.status,
    appointment.startTime,
    cutoffMins,
  );

  return (
    <div className="booking-shell">
      <header className="booking-header">
        <a href={`/${appointment.shop.slug}`} className="brand">
          salonify<span> / </span>
          {appointment.shop.name}
        </a>
        <span className="header-note">Manage booking</span>
      </header>
      <main className="booking-main">
        <ManageClient
          token={token}
          appointment={{
            id: appointment.id,
            status: appointment.status,
            startTime: appointment.startTime.toISOString(),
            staffId: appointment.staff.id,
            staffName: appointment.staff.name,
            clientName: appointment.clientName,
            notes: appointment.notes,
            totalPrice: appointment.totalPrice
              ? Number(appointment.totalPrice)
              : null,
            services: appointment.services.map((s) => ({
              id: s.serviceId,
              name: s.service.name,
              durationMins: s.service.durationMins,
            })),
          }}
          shop={{
            slug: appointment.shop.slug,
            name: appointment.shop.name,
            phoneNumber: appointment.shop.phoneNumber,
            address: appointment.shop.address,
            mapsUrl: appointment.shop.mapsUrl,
            timeZone,
            today,
            maxAdvanceDays: appointment.shop.settings?.maxAdvanceDays ?? 14,
            cutoffMins,
          }}
          eligibleStaff={eligibleStaff}
          initialModify={modifyCheck}
        />
      </main>
    </div>
  );
}
