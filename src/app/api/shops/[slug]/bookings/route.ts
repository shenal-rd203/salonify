import { Prisma } from "@prisma/client";
import { AvailabilityInputError } from "@/lib/availability";
import { parseBooking } from "@/lib/booking-input";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { BookingError, shopAvailability } from "@/lib/shop-availability";
import { revalidateAvailabilityCache } from "@/lib/shop-cache";
import { shopTimeZone } from "@/lib/shop-time";
import {
  formatSalonDateTime,
  getAppBaseUrl,
  sendWhatsAppNotification,
} from "@/lib/whatsapp";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const ip = getClientIp(request);
    const ipLimit = await checkRateLimit(`bookings:ip:${ip}`, 30, 60);
    if (!ipLimit.allowed) {
      return rateLimitExceededResponse(ipLimit.retryAfterSec);
    }

    const { slug } = await context.params;
    const text = await request.text();
    if (text.length > 5000) {
      throw new AvailabilityInputError("Booking request is too large");
    }
    const input = parseBooking(JSON.parse(text));

    const phoneLimit = await checkRateLimit(
      `bookings:phone:${input.phone}`,
      10,
      600,
    );
    if (!phoneLimit.allowed) {
      return rateLimitExceededResponse(phoneLimit.retryAfterSec);
    }

    const result = await prisma.$transaction(
      async (tx) => {
        // Serialize customer bookings per salon, then read fresh committed slots.
        const shops = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM shops WHERE slug = ${slug} FOR UPDATE`;
        if (!shops.length) throw new BookingError("Salon not found", 404);
        const existing = await tx.appointment.findUnique({
          where: { bookingRequestId: input.requestId },
          include: { staff: true, services: true, customer: true },
        });
        if (existing) {
          if (
            existing.shopId !== shops[0].id ||
            existing.customer?.phoneNumber !== input.phone ||
            existing.startTime.toISOString() !== input.startTime ||
            existing.clientName !== input.name ||
            existing.notes !== input.notes ||
            (input.staffId !== "any" && existing.staffId !== input.staffId) ||
            existing.services.length !== input.serviceIds.length ||
            existing.services.some(
              (s) => !input.serviceIds.includes(s.serviceId),
            )
          ) {
            throw new BookingError(
              "This request was already used for another booking",
              409,
            );
          }
          return {
            isDuplicate: true as const,
            response: {
              id: existing.id,
              manageToken: existing.manageToken,
              startTime: existing.startTime,
              endTime: existing.endTime,
              staffName: existing.staff.name,
              total: existing.totalPrice?.toString(),
              notes: existing.notes,
            },
          };
        }
        const { shop, availability } = await shopAvailability(
          tx,
          slug,
          input.date,
          input.serviceIds,
          input.staffId === "any" ? undefined : input.staffId,
        );
        const slot = availability.slots.find(
          (s) => s.startTime === input.startTime,
        );
        if (!slot) {
          throw new BookingError(
            "That time is no longer available. Please choose another time.",
            409,
          );
        }
        const staffId =
          input.staffId === "any"
            ? [...slot.staffIds].sort()[0]
            : input.staffId;
        const customer = await tx.customer.upsert({
          where: {
            shopId_phoneNumber: {
              shopId: shop.id,
              phoneNumber: input.phone,
            },
          },
          update: input.name ? { name: input.name } : {},
          create: {
            shopId: shop.id,
            phoneNumber: input.phone,
            name: input.name,
          },
        });
        const total = shop.services.reduce(
          (sum, s) => sum.add(s.price),
          new Prisma.Decimal(0),
        );
        const saved = await tx.appointment.create({
          data: {
            shopId: shop.id,
            staffId,
            customerId: customer.id,
            clientName: input.name,
            notes: input.notes,
            startTime: new Date(slot.startTime),
            endTime: new Date(slot.endTime),
            source: "WEB",
            totalPrice: total,
            bookingRequestId: input.requestId,
            services: {
              create: input.serviceIds.map((serviceId) => {
                const svc = shop.services.find((s) => s.id === serviceId)!;
                return {
                  serviceId,
                  priceAtBooking: svc.price,
                  durationAtBooking: svc.durationMins,
                };
              }),
            },
          },
        });
        const staffName = shop.staff.find((s) => s.id === staffId)!.name;
        return {
          isDuplicate: false as const,
          notifyMeta: {
            shopId: shop.id,
            shopSlug: shop.slug,
            shopName: shop.name,
            timeZone: shopTimeZone(shop.slug, shop.timeZone),
            location: shop.mapsUrl || shop.address || shop.name,
            services: shop.services.map((s) => s.name).join(", "),
          },
          response: {
            id: saved.id,
            manageToken: saved.manageToken,
            startTime: saved.startTime,
            endTime: saved.endTime,
            staffName,
            total: total.toString(),
            notes: saved.notes,
          },
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
        maxWait: 10000,
      },
    );

    if (!result.isDuplicate && result.response.manageToken) {
      revalidateAvailabilityCache(slug);
      const baseUrl = getAppBaseUrl(request);
      const totalNum = Number(result.response.total ?? 0);
      await sendWhatsAppNotification({
        shopId: result.notifyMeta.shopId,
        appointmentId: result.response.id,
        type: "BOOKING_CONFIRMATION",
        recipientPhone: input.phone,
        params: {
          customerName: input.name,
          shopName: result.notifyMeta.shopName,
          services: result.notifyMeta.services,
          staffName: result.response.staffName,
          dateTime: formatSalonDateTime(
            result.response.startTime,
            result.notifyMeta.timeZone,
          ),
          totalLkr: `Rs. ${totalNum.toLocaleString("en-LK", { maximumFractionDigits: 2 })}`,
          manageUrl: `${baseUrl}/manage/${result.response.manageToken}`,
          location: result.notifyMeta.location,
        },
      });
    }

    return Response.json(result.response, { status: 201, headers });
  } catch (error) {
    const status =
      error instanceof AvailabilityInputError || error instanceof SyntaxError
        ? 400
        : error instanceof BookingError
          ? error.status
          : 503;
    return Response.json(
      {
        error:
          status === 503
            ? "Booking could not be confirmed. Please retry."
            : (error as Error).message,
      },
      { status, headers },
    );
  }
}
