import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getShopOperatingStatus } from "@/lib/shop-status";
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
      mapsUrl: true,
      logoUrl: true,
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
          avatarUrl: true,
          services: { select: { serviceId: true } },
        },
      },
    },
  });
  if (!shop) notFound();
  const timeZone = shopTimeZone(slug, shop.timeZone);
  const isOpen = shop.settings?.isBookingOpen ?? false;
  const operatingStatus = getShopOperatingStatus(
    shop.settings?.operatingHours,
    timeZone,
    isOpen,
  );
  return (
    <BookingPage
      shop={{
        slug,
        name: shop.name,
        address: shop.address,
        mapsUrl: shop.mapsUrl,
        logoUrl: shop.logoUrl,
        phone: shop.phoneNumber,
        timeZone,
        today: localDate(new Date(), timeZone),
        maxAdvanceDays: shop.settings?.maxAdvanceDays ?? 14,
        cancelCutoffMins: shop.settings?.cancelCutoffMins ?? 60,
        isOpen,
        operatingStatus,
        services: shop.services.map((s) => ({ ...s, price: Number(s.price) })),
        staff: shop.staff.map((s) => ({
          id: s.id,
          name: s.name,
          avatarUrl: s.avatarUrl,
          serviceIds: s.services.map((svc) => svc.serviceId),
        })),
      }}
    />
  );
}
