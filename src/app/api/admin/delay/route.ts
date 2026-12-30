import { Prisma } from "@prisma/client";
import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import {
  localDayUtcBounds,
  validateDelayMinutes,
} from "@/lib/admin-schedule";
import { AvailabilityInputError, validateDate } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { localDate, shopTimeZone } from "@/lib/shop-time";

export const runtime = "nodejs";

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
    const minutes = validateDelayMinutes(raw.minutes);
    const requestedDate =
      typeof raw.date === "string" && raw.date.trim() ? raw.date.trim() : null;
    if (requestedDate) validateDate(requestedDate);

    const deltaMs = minutes * 60_000;
    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM shops WHERE id = ${shopId} FOR UPDATE`;

        const shop = await tx.shop.findUnique({
          where: { id: shopId },
          select: { slug: true, timeZone: true },
        });
        if (!shop) return { kind: "not_found" as const };

        const timeZone = shopTimeZone(shop.slug, shop.timeZone);
        const now = new Date();
        const date = requestedDate ?? localDate(now, timeZone);
        const { end: dayEnd } = localDayUtcBounds(date, timeZone);

        const affected = await tx.appointment.findMany({
          where: {
            shopId,
            status: "BOOKED",
            startTime: { gte: now, lt: dayEnd },
          },
          select: { id: true, startTime: true, endTime: true },
          orderBy: { startTime: "asc" },
        });

        for (const appt of affected) {
          await tx.appointment.update({
            where: { id: appt.id },
            data: {
              startTime: new Date(appt.startTime.getTime() + deltaMs),
              endTime: new Date(appt.endTime.getTime() + deltaMs),
            },
          });
        }

        return {
          kind: "ok" as const,
          minutes,
          shiftedCount: affected.length,
          affectedIds: affected.map((a) => a.id),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
        maxWait: 10000,
      },
    );

    if (result.kind === "not_found") {
      return Response.json(
        { error: "Salon not found" },
        { status: 404, headers },
      );
    }
    return Response.json(
      {
        minutes: result.minutes,
        shiftedCount: result.shiftedCount,
        affectedIds: result.affectedIds,
      },
      { status: 200, headers },
    );
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json(
        { error: error.message },
        { status: 400, headers },
      );
    }
    console.error("Admin shop delay failed", error);
    return Response.json(
      { error: "Could not apply shop delay" },
      { status: 503, headers },
    );
  }
}
