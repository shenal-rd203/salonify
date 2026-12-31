import { canModifyAppointment } from "@/lib/booking-manage";
import { prisma } from "@/lib/prisma";
import { revalidateAvailabilityCache } from "@/lib/shop-cache";
import { shopTimeZone } from "@/lib/shop-time";
import { formatSalonDateTime, sendWhatsAppNotification } from "@/lib/whatsapp";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  };
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) {
    return Response.json(
      { error: "Appointment not found" },
      { status: 404, headers },
    );
  }
  try {
    const appointment = await prisma.appointment.findUnique({
      where: { manageToken: token },
      select: {
        id: true,
        shopId: true,
        status: true,
        startTime: true,
        clientName: true,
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
      },
    });
    if (!appointment) {
      return Response.json(
        { error: "Appointment not found" },
        { status: 404, headers },
      );
    }
    if (appointment.status === "CANCELLED") {
      return Response.json({ status: "CANCELLED" }, { headers });
    }

    const cutoffMins = appointment.shop.settings?.cancelCutoffMins ?? 60;
    const check = canModifyAppointment(
      appointment.status,
      appointment.startTime,
      cutoffMins,
    );
    if (!check.allowed) {
      if (check.reason === "PAST_CUTOFF") {
        return Response.json(
          {
            error: `Online cancellations close ${check.cutoffMins} minutes before your appointment. Please call the salon directly.`,
            code: "PAST_CUTOFF",
            shopPhone: appointment.shop.phoneNumber,
          },
          { status: 409, headers },
        );
      }
      return Response.json(
        {
          error: "This appointment can no longer be cancelled online.",
          code: "NOT_BOOKED",
        },
        { status: 409, headers },
      );
    }

    const updated = await prisma.appointment.updateMany({
      where: {
        id: appointment.id,
        status: "BOOKED",
      },
      data: { status: "CANCELLED" },
    });
    if (updated.count === 1) {
      revalidateAvailabilityCache(appointment.shop.slug);
      if (appointment.customer?.phoneNumber) {
        const timeZone = shopTimeZone(
          appointment.shop.slug,
          appointment.shop.timeZone,
        );
        await sendWhatsAppNotification({
          shopId: appointment.shopId,
          appointmentId: appointment.id,
          type: "BOOKING_CANCELLED",
          recipientPhone: appointment.customer.phoneNumber,
          params: {
            customerName:
              appointment.clientName || appointment.customer.name || "Guest",
            shopName: appointment.shop.name,
            dateTime: formatSalonDateTime(appointment.startTime, timeZone),
          },
        });
      }
      return Response.json({ status: "CANCELLED" }, { headers });
    }

    const latest = await prisma.appointment.findUnique({
      where: { id: appointment.id },
      select: { status: true },
    });
    if (latest?.status === "CANCELLED") {
      return Response.json({ status: "CANCELLED" }, { headers });
    }
    return Response.json(
      {
        error: "This appointment can no longer be cancelled online.",
        code: "NOT_BOOKED",
      },
      { status: 409, headers },
    );
  } catch {
    return Response.json(
      { error: "Cancellation failed. Please try again." },
      { status: 503, headers },
    );
  }
}
