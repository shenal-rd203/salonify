import { AvailabilityInputError, validateDate } from "@/lib/availability";
import { canModifyAppointment } from "@/lib/booking-manage";
import { prisma } from "@/lib/prisma";
import {
  BookingError,
  loadCachedShopAvailabilityRange,
  parseAvailabilityDays,
} from "@/lib/shop-availability";

export const runtime = "nodejs";

const HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

export async function GET(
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
    const query = new URL(request.url).searchParams;
    const date = query.get("date") ?? "";
    validateDate(date);
    const requestedDays = parseAvailabilityDays(query.get("days"));
    const rawStaffId = query.get("staffId") ?? undefined;
    if (rawStaffId !== undefined && (!rawStaffId || rawStaffId.length > 100)) {
      throw new AvailabilityInputError("Invalid professional selection");
    }
    const staffId = rawStaffId === "any" ? undefined : rawStaffId;

    const appointment = await prisma.appointment.findUnique({
      where: { manageToken: token },
      select: {
        id: true,
        status: true,
        startTime: true,
        shop: {
          select: {
            slug: true,
            phoneNumber: true,
            settings: { select: { cancelCutoffMins: true } },
          },
        },
        services: { select: { serviceId: true } },
      },
    });
    if (!appointment) {
      return Response.json(
        { error: "Appointment not found" },
        { status: 404, headers: HEADERS },
      );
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
            error: `Online changes close ${check.cutoffMins} minutes before your appointment. Please call the salon directly.`,
            code: "PAST_CUTOFF",
            shopPhone: appointment.shop.phoneNumber,
          },
          { status: 409, headers: HEADERS },
        );
      }
      return Response.json(
        {
          error: "This appointment can no longer be rescheduled online.",
          code: "NOT_BOOKED",
        },
        { status: 409, headers: HEADERS },
      );
    }

    const serviceIds = appointment.services.map((s) => s.serviceId);
    if (!serviceIds.length) {
      return Response.json(
        {
          error: "This appointment cannot be rescheduled online.",
          code: "NOT_BOOKED",
        },
        { status: 409, headers: HEADERS },
      );
    }

    const result = await loadCachedShopAvailabilityRange({
      slug: appointment.shop.slug,
      startDate: date,
      days: requestedDays ?? 1,
      serviceIds,
      staffId,
      excludeAppointmentId: appointment.id,
    });
    if (requestedDays !== null) {
      return Response.json(
        {
          date: result.date,
          timeZone: result.timeZone,
          durationMins: result.durationMins,
          slotIntervalMins: result.slotIntervalMins,
          days: result.days,
        },
        { headers: HEADERS },
      );
    }
    return Response.json(
      {
        date: result.date,
        timeZone: result.timeZone,
        durationMins: result.durationMins,
        slotIntervalMins: result.slotIntervalMins,
        slots: result.slots,
      },
      { headers: HEADERS },
    );
  } catch (error) {
    if (error instanceof AvailabilityInputError) {
      return Response.json(
        { error: error.message },
        { status: 400, headers: HEADERS },
      );
    }
    if (error instanceof BookingError) {
      return Response.json(
        { error: error.message },
        { status: error.status, headers: HEADERS },
      );
    }
    console.error("Manage availability lookup failed", error);
    return Response.json(
      { error: "Availability is temporarily unavailable" },
      { status: 503, headers: HEADERS },
    );
  }
}
