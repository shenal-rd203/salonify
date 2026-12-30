import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { localDate, shopTimeZone } from "@/lib/shop-time";
import BookingPage from "./booking-page";
import "./booking.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Book an appointment | Salonify",
  description: "Choose your services, professional and appointment time.",
};

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: {
      name: true,
      address: true,
      phoneNumber: true,
      timeZone: true,
      settings: true,
      services: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          price: true,
          durationMins: true,
          category: true,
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
  });
  if (!shop) notFound();
  const timeZone = shopTimeZone(slug, shop.timeZone);
  return (
    <BookingPage
      shop={{
        slug,
        name: shop.name,
        address: shop.address,
        phone: shop.phoneNumber,
        timeZone,
        today: localDate(new Date(), timeZone),
        maxAdvanceDays: shop.settings?.maxAdvanceDays ?? 14,
        isOpen: shop.settings?.isBookingOpen ?? false,
        services: shop.services.map((s) => ({ ...s, price: Number(s.price) })),
        staff: shop.staff.map((s) => ({
          id: s.id,
          name: s.name,
          serviceIds: s.services.map((s) => s.serviceId),
        })),
      }}
    />
  );
}
