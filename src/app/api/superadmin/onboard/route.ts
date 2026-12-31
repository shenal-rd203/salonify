import { AdminRole, Prisma } from "@prisma/client";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { parseOnboardPayload } from "@/lib/admin-settings";
import { AvailabilityInputError } from "@/lib/availability";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { BookingError } from "@/lib/shop-availability";
import { revalidateShopCache } from "@/lib/shop-cache";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    if (admin.role !== "SUPER_ADMIN") {
      return Response.json({ error: "Forbidden" }, { status: 403, headers });
    }

    const raw = await request.json();
    const input = parseOnboardPayload(raw);

    const created = await prisma.$transaction(
      async (tx) => {
        const existingShop = await tx.shop.findUnique({
          where: { slug: input.shop.slug },
          select: { id: true },
        });
        if (existingShop) {
          throw new BookingError(
            `A salon with slug "${input.shop.slug}" already exists.`,
            409,
          );
        }
        const existingAdmin = await tx.adminUser.findUnique({
          where: { email: input.owner.email },
          select: { id: true },
        });
        if (existingAdmin) {
          throw new BookingError(
            `An admin account with email "${input.owner.email}" already exists.`,
            409,
          );
        }

        const shop = await tx.shop.create({
          data: {
            slug: input.shop.slug,
            name: input.shop.name,
            tagline: input.shop.tagline,
            about: input.shop.about,
            phoneNumber: input.shop.phoneNumber,
            address: input.shop.address,
            mapsUrl: input.shop.mapsUrl,
            logoUrl: input.shop.logoUrl,
            galleryUrls: input.shop.galleryUrls,
            timeZone: input.shop.timeZone,
            settings: {
              create: {
                minNoticeHours: input.settings.minNoticeHours,
                maxAdvanceDays: input.settings.maxAdvanceDays,
                bufferMins: input.settings.bufferMins,
                cancelCutoffMins: input.settings.cancelCutoffMins,
                isBookingOpen: true,
                operatingHours: input.settings
                  .operatingHours as Prisma.InputJsonValue,
              },
            },
          },
        });

        const staffIdByName = new Map<string, string>();
        const allStaffIds: string[] = [];
        for (let i = 0; i < input.staff.length; i++) {
          const s = input.staff[i];
          const saved = await tx.staff.create({
            data: {
              shopId: shop.id,
              name: s.name,
              title: s.title,
              avatarUrl: s.avatarUrl,
              displayOrder: i + 1,
              isActive: true,
            },
          });
          staffIdByName.set(s.name.toLowerCase(), saved.id);
          allStaffIds.push(saved.id);
        }

        for (const svc of input.services) {
          const targetStaffIds = svc.staffNames.length
            ? svc.staffNames.map((n) => {
                const id = staffIdByName.get(n.toLowerCase());
                if (!id) {
                  throw new AvailabilityInputError(
                    `Unknown stylist "${n}" assigned to service "${svc.name}"`,
                  );
                }
                return id;
              })
            : allStaffIds;

          await tx.service.create({
            data: {
              shopId: shop.id,
              name: svc.name,
              description: svc.description,
              imageUrl: svc.imageUrl,
              category: svc.category,
              durationMins: svc.durationMins,
              price: svc.price,
              isActive: true,
              staffMembers: {
                create: Array.from(new Set(targetStaffIds)).map((staffId) => ({
                  staffId,
                })),
              },
            },
          });
        }

        const owner = await tx.adminUser.create({
          data: {
            shopId: shop.id,
            name: input.owner.name,
            email: input.owner.email,
            role: AdminRole.OWNER,
            passwordHash: hashPassword(input.owner.password),
            isActive: true,
          },
        });

        return {
          shop: {
            id: shop.id,
            slug: shop.slug,
            name: shop.name,
          },
          owner: {
            email: owner.email,
            name: owner.name,
          },
          bookingUrl: `/${shop.slug}`,
          staffCount: input.staff.length,
          serviceCount: input.services.length,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 20000,
        maxWait: 10000,
      },
    );

    revalidateShopCache(created.shop.slug);
    return Response.json(created, { status: 201, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json({ error: error.message }, { status: 400, headers });
    }
    if (error instanceof BookingError) {
      return Response.json(
        { error: error.message },
        { status: error.status, headers },
      );
    }
    console.error("Onboarding failed", error);
    return Response.json(
      { error: "Could not create salon. Please try again." },
      { status: 503, headers },
    );
  }
}
