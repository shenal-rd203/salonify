import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { loadShopStorefront } from "@/lib/shop-storefront";
import SalonStorefront from "./salon-storefront";
import "./storefront.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { name: true, tagline: true, address: true },
  });
  if (!shop) {
    return {
      title: "Salon not found | Salonify",
    };
  }
  return {
    title: `${shop.name} | Salonify`,
    description:
      shop.tagline ||
      `Book appointments online at ${shop.name}${shop.address ? ` in ${shop.address}` : ""}.`,
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const shop = await loadShopStorefront(slug);
  if (!shop) notFound();

  return <SalonStorefront shop={shop} />;
}
