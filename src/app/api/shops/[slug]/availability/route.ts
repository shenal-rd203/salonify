import { AvailabilityInputError, validateDate } from "@/lib/availability";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import {
  BookingError,
  loadCachedShopAvailabilityRange,
  parseAvailabilityDays,
} from "@/lib/shop-availability";

export const runtime = "nodejs";

function json(body: unknown, status = 200, extraHeaders?: HeadersInit) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...extraHeaders },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const ip = getClientIp(request);
    const limit = await checkRateLimit(`availability:ip:${ip}`, 120, 60);
    if (!limit.allowed) return rateLimitExceededResponse(limit.retryAfterSec);

    const { slug } = await context.params;
    const query = new URL(request.url).searchParams;
    const date = query.get("date") ?? "";
    validateDate(date);
    const requestedDays = parseAvailabilityDays(query.get("days"));
    const serviceIds = query.getAll("serviceId");
    const staffId = query.get("staffId") ?? undefined;
    if (
      !serviceIds.length ||
      serviceIds.length > 20 ||
      serviceIds.some((id) => !id || id.length > 100) ||
      new Set(serviceIds).size !== serviceIds.length ||
      (staffId !== undefined && (!staffId || staffId.length > 100))
    ) {
      throw new AvailabilityInputError(
        "Provide 1–20 distinct serviceId parameters and an optional staffId",
      );
    }
    const result = await loadCachedShopAvailabilityRange({
      slug,
      startDate: date,
      days: requestedDays ?? 1,
      serviceIds,
      staffId,
    });
    const { timings } = result;
    const timingHeader = {
      "Server-Timing": `catalog;dur=${timings.catalogMs.toFixed(1)}, busy;dur=${timings.busyMs.toFixed(1)}, compute;dur=${timings.computeMs.toFixed(1)}, total;dur=${timings.totalMs.toFixed(1)}`,
    };
    if (requestedDays !== null) {
      return json(
        {
          date: result.date,
          timeZone: result.timeZone,
          durationMins: result.durationMins,
          slotIntervalMins: result.slotIntervalMins,
          days: result.days,
        },
        200,
        timingHeader,
      );
    }
    return json(
      {
        date: result.date,
        timeZone: result.timeZone,
        durationMins: result.durationMins,
        slotIntervalMins: result.slotIntervalMins,
        slots: result.slots,
      },
      200,
      timingHeader,
    );
  } catch (error) {
    if (error instanceof AvailabilityInputError)
      return json({ error: error.message }, 400);
    if (error instanceof BookingError)
      return json({ error: error.message }, error.status);
    console.error("Availability lookup failed", error);
    return json({ error: "Availability is temporarily unavailable" }, 503);
  }
}
