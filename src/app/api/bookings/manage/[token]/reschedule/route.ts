import { Prisma } from "@prisma/client";
import { AvailabilityInputError } from "@/lib/availability";
import { parseReschedule } from "@/lib/booking-input";
import { canModifyAppointment } from "@/lib/booking-manage";
import { prisma } from "@/lib/prisma";
import { BookingError, shopAvailability } from "@/lib/shop-availability";
import { revalidateAvailabilityCache } from "@/lib/shop-cache";
import { shopTimeZone } from "@/lib/shop-time";
import {
  formatSalonDateTime,
  getAppBaseUrl,
  sendWhatsAppNotification,
} from "@/lib/whatsapp";

export const runtime = "nodejs";

const HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(token)) {
      return Response.json(
        { error: "Appointment not found" },
        { status: 404, headers: HEADERS },
      );
    }
    const text = await request.text();
    if (text.length > 5000) {
      throw new AvailabilityInputError("Reschedule request is too large");
    }
    const input = parseReschedule(JSON.parse(text));

    const result = await prisma.$transaction(
      async (tx) => {
        const found = await tx.appointment.findUnique({
          where: { manageToken: token },
          select: { id: true, shopId: true },
        });
        if (!found) throw new BookingError("Appointment not found", 404);

        await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM shops WHERE id = ${found.shopId} FOR UPDATE`;

        const current = await tx.appointment.findUnique({
          where: { id: found.id },
          select: {
            id: true,
            shopId: true,
            status: true,
            staffId: true,
            clientName: true,
            manageToken: true,
            startTime: true,
            customer: { select: { name: true, phoneNumber: true } },
            shop: {
              select: {
                slug: true,
                name: true,
                timeZone: true,
                phoneNumber: true,
                settings: { select: { cancelCutoffMins: true } },
              },
            },
            services: { select: { serviceId: true } },
          },
        });
        if (!current) throw new BookingError("Appointment not found", 404);

        const cutoffMins = current.shop.settings?.cancelCutoffMins ?? 60;
        const check = canModifyAppointment(
          current.status,
          current.startTime,
          cutoffMins,
        );
        if (!check.allowed) {
          throw new BookingError(
            check.reason === "PAST_CUTOFF"
              ? `Online changes close ${check.cutoffMins} minutes before your appointment. Please call the salon directly.`
              : "This appointment can no longer be rescheduled online.",
            409,
          );
        }

        const serviceIds = current.services.map((s) => s.serviceId);
        if (!serviceIds.length) {
          throw new BookingError(
            "This appointment cannot be rescheduled online.",
            409,
          );
        }

        const requestedStaffId = input.staffId ?? current.staffId;
        const { shop, availability } = await shopAvailability(
          tx,
          current.shop.slug,
          input.date,
          serviceIds,
          requestedStaffId === "any" ? undefined : requestedStaffId,
          current.id,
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

        const nextStaffId =
          requestedStaffId === "any"
            ? [...slot.staffIds].sort()[0]
            : requestedStaffId;

        const updated = await tx.appointment.update({
          where: { id: current.id },
          data: {
            staffId: nextStaffId,
            startTime: new Date(slot.startTime),
            endTime: new Date(slot.endTime),
            reminderSentAt: null,
          },
        });

        const staffName = shop.staff.find((s) => s.id === nextStaffId)!.name;
        return {
          response: {
            id: updated.id,
            startTime: updated.startTime,
            endTime: updated.endTime,
            staffId: nextStaffId,
            staffName,
            status: updated.status,
          },
          notifyMeta: {
            shopId: current.shopId,
            shopSlug: current.shop.slug,
            shopName: current.shop.name,
            timeZone: shopTimeZone(current.shop.slug, current.shop.timeZone),
            recipientPhone: current.customer?.phoneNumber ?? null,
            customerName:
              current.clientName || current.customer?.name || "Guest",
            manageToken: current.manageToken,
          },
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
        maxWait: 10000,
      },
    );

    revalidateAvailabilityCache(result.notifyMeta.shopSlug);

    if (result.notifyMeta.recipientPhone && result.notifyMeta.manageToken) {
      const baseUrl = getAppBaseUrl(request);
      await sendWhatsAppNotification({
        shopId: result.notifyMeta.shopId,
        appointmentId: result.response.id,
        type: "BOOKING_RESCHEDULED",
        recipientPhone: result.notifyMeta.recipientPhone,
        params: {
          customerName: result.notifyMeta.customerName,
          shopName: result.notifyMeta.shopName,
          staffName: result.response.staffName,
          newDateTime: formatSalonDateTime(
            result.response.startTime,
            result.notifyMeta.timeZone,
          ),
          manageUrl: `${baseUrl}/manage/${result.notifyMeta.manageToken}`,
        },
      });
    }

    return Response.json(result.response, { status: 200, headers: HEADERS });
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
            ? "Could not reschedule appointment. Please retry."
            : (error as Error).message,
      },
      { status, headers: HEADERS },
    );
  }
}
