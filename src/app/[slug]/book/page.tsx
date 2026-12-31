import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { loadShopStorefront } from "@/lib/shop-storefront";
import BookingPage, { BookingPageWithParams } from "../booking-page";
import "../booking.css";

export const revalidate = 86400;
export const dynamicParams = true;

export async function generateStaticParams() {
  try {
    const shops = await prisma.shop.findMany({
      select: { slug: true },
      take: 100,
    });
    return shops.map((s) => ({ slug: s.slug }));
  } catch {
    return [];
  }
}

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
    <Suspense fallback={<BookingPage shop={shop} />}>
      <BookingPageWithParams shop={shop} />
    </Suspense>
  );
}
