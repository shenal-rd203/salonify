import { AppointmentSource, AppointmentStatus, Prisma } from "@prisma/client";
import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { localDateTimeToUtc } from "@/lib/admin-schedule";
import { AvailabilityInputError } from "@/lib/availability";
import { normalizeSriLankanMobile } from "@/lib/booking-input";
import { prisma } from "@/lib/prisma";
import { BookingError } from "@/lib/shop-availability";
import { revalidateAvailabilityCache } from "@/lib/shop-cache";
import { shopTimeZone } from "@/lib/shop-time";

export const runtime = "nodejs";

const VALID_SOURCES = new Set<AppointmentSource>([
  "PHONE",
  "WALK_IN",
  "BLOCK",
]);

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    const raw = (await request.json()) as Record<string, unknown>;
    const shopId = await resolveAdminShop(
      admin,
      typeof raw.shopId === "string" ? raw.shopId : null,
    );
    if (!shopId) {
      return Response.json(
        { error: "No salon assigned to this account" },
        { status: 403, headers },
      );
    }

    const source = raw.source as AppointmentSource;
    if (!VALID_SOURCES.has(source)) {
      throw new AvailabilityInputError("Source must be PHONE, WALK_IN, or BLOCK");
    }
    const staffId = typeof raw.staffId === "string" ? raw.staffId.trim() : "";
    if (!staffId) throw new AvailabilityInputError("Select a stylist");

    const date = typeof raw.date === "string" ? raw.date.trim() : "";
    const startTimeLocal =
      typeof raw.startTimeLocal === "string" ? raw.startTimeLocal.trim() : "";

    const rawServiceIds = Array.isArray(raw.serviceIds) ? raw.serviceIds : [];
    const serviceIds = Array.from(
      new Set(
        rawServiceIds.filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0,
        ),
      ),
    );

    let durationMins: number | null = null;
    if (raw.durationMins !== undefined && raw.durationMins !== null) {
      const parsed = Number(raw.durationMins);
      if (!Number.isSafeInteger(parsed) || parsed < 5 || parsed > 480) {
        throw new AvailabilityInputError("Duration must be between 5 and 480 minutes");
      }
      durationMins = parsed;
    }
    if (!serviceIds.length && durationMins === null) {
      throw new AvailabilityInputError("Select a service or specify a duration");
    }

    const clientName =
      typeof raw.clientName === "string"
        ? raw.clientName.trim().slice(0, 100) || null
        : null;
    const rawPhone = typeof raw.phone === "string" ? raw.phone.trim() : "";
    const normalizedPhone = rawPhone
      ? normalizeSriLankanMobile(rawPhone)
      : null;
    const notes =
      typeof raw.notes === "string"
        ? raw.notes.trim().slice(0, 500) || null
        : null;
    const allowOverlap = raw.allowOverlap === true;
    const startImmediately =
      source === "WALK_IN" && raw.startImmediately === true;

    const created = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM shops WHERE id = ${shopId} FOR UPDATE`;

        const shop = await tx.shop.findUnique({
          where: { id: shopId },
          select: { id: true, slug: true, timeZone: true },
        });
        if (!shop) throw new BookingError("Salon not found", 404);

        const staff = await tx.staff.findFirst({
          where: { id: staffId, shopId, isActive: true },
          select: { id: true, name: true },
        });
        if (!staff) throw new AvailabilityInputError("Stylist not found for this salon");

        const services = serviceIds.length
          ? await tx.service.findMany({
              where: { id: { in: serviceIds }, shopId },
              select: { id: true, name: true, durationMins: true, price: true },
            })
          : [];
        if (services.length !== serviceIds.length) {
          throw new AvailabilityInputError("One or more services are invalid");
        }

        const timeZone = shopTimeZone(shop.slug, shop.timeZone);
        const startTime = localDateTimeToUtc(date, startTimeLocal, timeZone);
        const totalDurationMins = services.length
          ? services.reduce((sum, s) => sum + s.durationMins, 0)
          : durationMins!;
        const endTime = new Date(
          startTime.getTime() + totalDurationMins * 60_000,
        );

        if (!allowOverlap) {
          const conflict = await tx.appointment.findFirst({
            where: {
              shopId,
              staffId,
              status: { not: "CANCELLED" },
              startTime: { lt: endTime },
              endTime: { gt: startTime },
            },
            select: { id: true, startTime: true, endTime: true },
          });
          if (conflict) {
            throw new BookingError(
              "This stylist already has a booking overlapping that time.",
              409,
            );
          }
        }

        let customerId: string | null = null;
        if (normalizedPhone && source !== "BLOCK") {
          const customer = await tx.customer.upsert({
            where: {
              shopId_phoneNumber: {
                shopId,
                phoneNumber: normalizedPhone,
              },
            },
            update: clientName ? { name: clientName } : {},
            create: {
              shopId,
              phoneNumber: normalizedPhone,
              name: clientName,
            },
          });
          customerId = customer.id;
        }

        const status: AppointmentStatus =
          source === "BLOCK"
            ? "BLOCKED"
            : startImmediately
              ? "IN_CHAIR"
              : "BOOKED";

        const totalPrice = services.length
          ? services.reduce(
              (sum, s) => sum.add(s.price),
              new Prisma.Decimal(0),
            )
          : null;

        const saved = await tx.appointment.create({
          data: {
            shopId,
            staffId,
            customerId,
            clientName: clientName ?? (source === "BLOCK" ? "Time Block" : source === "WALK_IN" ? "Walk-In" : "Phone Booking"),
            notes,
            startTime,
            endTime,
            actualStartTime: status === "IN_CHAIR" ? new Date() : null,
            status,
            source,
            manageToken: source === "BLOCK" ? null : undefined,
            totalPrice,
            services: services.length
              ? {
                  create: services.map((s) => ({
                    serviceId: s.id,
                    priceAtBooking: s.price,
                    durationAtBooking: s.durationMins,
                  })),
                }
              : undefined,
          },
          include: {
            staff: { select: { id: true, name: true } },
            customer: {
              select: { phoneNumber: true, noShowStrikes: true },
            },
            services: {
              include: { service: { select: { id: true, name: true, durationMins: true } } },
            },
          },
        });

        return {
          shopSlug: shop.slug,
          data: {
            id: saved.id,
            staffId: saved.staffId,
            staffName: saved.staff.name,
            clientName: saved.clientName,
            phoneNumber: saved.customer?.phoneNumber ?? null,
            noShowStrikes: saved.customer?.noShowStrikes ?? 0,
            startTime: saved.startTime.toISOString(),
            endTime: saved.endTime.toISOString(),
            status: saved.status,
            source: saved.source,
            notes: saved.notes,
            totalPrice: saved.totalPrice !== null ? Number(saved.totalPrice) : null,
            services: saved.services.map((s) => ({
              id: s.service.id,
              name: s.service.name,
              durationMins: s.durationAtBooking ?? s.service.durationMins,
            })),
          },
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
        maxWait: 10000,
      },
    );

    revalidateAvailabilityCache(created.shopSlug);
    return Response.json(created.data, { status: 201, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json(
        { error: error.message },
        { status: 400, headers },
      );
    }
    if (error instanceof BookingError) {
      return Response.json(
        {
          error: error.message,
          ...(error.status === 409 ? { code: "OVERLAP_CONFLICT" } : {}),
        },
        { status: error.status, headers },
      );
    }
    console.error("Admin quick-add failed", error);
    return Response.json(
      { error: "Could not save entry. Please try again." },
      { status: 503, headers },
    );
  }
}
