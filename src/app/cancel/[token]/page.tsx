import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { shopTimeZone } from "@/lib/shop-time";
import CancelButton from "./cancel-button";
import "../../[slug]/booking.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Manage appointment | Salonify",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function CancelPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const appointment = await prisma.appointment.findUnique({
    where: { manageToken: token },
    select: {
      status: true,
      startTime: true,
      totalPrice: true,
      shop: { select: { slug: true, name: true, timeZone: true } },
      staff: { select: { name: true } },
      services: { select: { service: { select: { name: true } } } },
    },
  });
  if (!appointment) notFound();
  const when = new Intl.DateTimeFormat("en-LK", {
    timeZone: shopTimeZone(appointment.shop.slug, appointment.shop.timeZone),
    dateStyle: "full",
    timeStyle: "short",
  }).format(appointment.startTime);
  return (
    <div className="booking-shell">
      <main className="booking-main">
        <section className="booking-panel confirmation">
          <p className="eyebrow">YOUR APPOINTMENT</p>
          <h1>{appointment.shop.name}</h1>
          <p>{when}</p>
          <p>With {appointment.staff.name}</p>
          <div className="summary-lines">
            {appointment.services.map((s, i) => (
              <p key={i}>{s.service.name}</p>
            ))}
            {appointment.totalPrice && (
              <strong>
                Rs. {Number(appointment.totalPrice).toLocaleString("en-LK")}
              </strong>
            )}
          </div>
          <CancelButton token={token} status={appointment.status} />
          <a
            className="action-link secondary"
            href={`/${appointment.shop.slug}`}
          >
            Back to salon
          </a>
        </section>
      </main>
    </div>
  );
}
