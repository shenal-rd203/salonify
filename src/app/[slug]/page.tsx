import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { loadShopStorefront } from "@/lib/shop-storefront";
import SalonStorefront from "./salon-storefront";
import "./storefront.css";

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
