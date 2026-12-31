import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadShopStorefront } from "@/lib/shop-storefront";
import { BookingPageWithParams } from "../booking-page";
import "../booking.css";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const shop = await loadShopStorefront(slug);
  return {
    title: shop ? `Book at ${shop.name} | Salonify` : "Book an appointment | Salonify",
    description: "Choose your services, professional and appointment time.",
  };
}

export default async function BookPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const shop = await loadShopStorefront(slug);
  if (!shop) notFound();

  return (
    <Suspense fallback={null}>
      <BookingPageWithParams shop={shop} />
    </Suspense>
  );
}
