import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { AdminRole } from "@prisma/client";
import { prisma } from "./prisma";

export const ADMIN_COOKIE_NAME = "salonify_admin_session";
const SESSION_TTL_DAYS = 14;

export type AuthenticatedAdmin = {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  shopId: string | null;
  shop: {
    id: string;
    slug: string;
    name: string;
    timeZone: string;
    phoneNumber: string;
  } | null;
};

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createAdminSession(adminUserId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  );
  await prisma.adminSession.create({
    data: {
      adminUserId,
      tokenHash: hashSessionToken(token),
      expiresAt,
    },
  });
  return { token, expiresAt };
}

export async function deleteAdminSession(token: string) {
  if (!token) return;
  await prisma.adminSession.deleteMany({
    where: { tokenHash: hashSessionToken(token) },
  });
}

export function buildSessionCookie(token: string, expiresAt: Date) {
  return {
    name: ADMIN_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
  };
}

export function buildClearSessionCookie() {
  return {
    name: ADMIN_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: new Date(0),
    maxAge: 0,
  };
}

export async function getCurrentAdmin(): Promise<AuthenticatedAdmin | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      adminUser: {
        include: {
          shop: {
            select: {
              id: true,
              slug: true,
              name: true,
              timeZone: true,
              phoneNumber: true,
            },
          },
        },
      },
    },
  });

  if (
    !session ||
    session.expiresAt <= new Date() ||
    !session.adminUser.isActive
  ) {
    return null;
  }

  return {
    id: session.adminUser.id,
    email: session.adminUser.email,
    name: session.adminUser.name,
    role: session.adminUser.role,
    shopId: session.adminUser.shopId,
    shop: session.adminUser.shop,
  };
}

export async function resolveAdminShop(
  admin: AuthenticatedAdmin,
  requestedShopId?: string | null,
): Promise<string | null> {
  if (admin.role !== "SUPER_ADMIN") {
    return admin.shopId ?? null;
  }
  if (requestedShopId) {
    const found = await prisma.shop.findUnique({
      where: { id: requestedShopId },
      select: { id: true },
    });
    return found?.id ?? null;
  }
  const first = await prisma.shop.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return first?.id ?? null;
}
