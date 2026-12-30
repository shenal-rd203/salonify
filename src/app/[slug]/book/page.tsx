import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { loadShopStorefront } from "@/lib/shop-storefront";
import BookingPage from "../booking-page";
import "../booking.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { name: true },
  });
  return {
    title: shop ? `Book at ${shop.name} | Salonify` : "Book an appointment | Salonify",
    description: "Choose your services, professional and appointment time.",
  };
}

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ serviceId?: string; staffId?: string }>;
}) {
  const { slug } = await params;
  const { serviceId, staffId } = await searchParams;
  const shop = await loadShopStorefront(slug);
  if (!shop) notFound();

  return (
    <BookingPage
      shop={shop}
      initialServiceId={serviceId}
      initialStaffId={staffId}
    />
  );
}
