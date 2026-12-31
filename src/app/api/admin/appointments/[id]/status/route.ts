import { AppointmentStatus } from "@prisma/client";
import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import {
  computeStatusTimestamps,
  computeStrikeDelta,
} from "@/lib/admin-schedule";
import { prisma } from "@/lib/prisma";
import { revalidateAvailabilityCache } from "@/lib/shop-cache";

export const runtime = "nodejs";

const ALLOWED_STATUSES = new Set<AppointmentStatus>([
  "BOOKED",
  "IN_CHAIR",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
  "BLOCKED",
]);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    const { id } = await params;
    const raw = (await request.json()) as Record<string, unknown>;
    const nextStatus = raw.status as AppointmentStatus;
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      return Response.json(
        { error: "Invalid appointment status" },
        { status: 400, headers },
      );
    }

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

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.appointment.findFirst({
        where: { id, shopId },
        select: {
          id: true,
          source: true,
          status: true,
          customerId: true,
          actualStartTime: true,
          shop: { select: { slug: true } },
        },
      });
      if (!existing) return { kind: "not_found" as const };

      if (
        existing.source === "BLOCK" &&
        nextStatus !== "CANCELLED" &&
        nextStatus !== "BLOCKED"
      ) {
        return { kind: "blocked_invalid" as const };
      }
      if (existing.source !== "BLOCK" && nextStatus === "BLOCKED") {
        return { kind: "not_block_invalid" as const };
      }

      const strikeDelta = computeStrikeDelta(existing.status, nextStatus);
      const timestamps = computeStatusTimestamps(
        nextStatus,
        existing.actualStartTime,
      );

      let noShowStrikes: number | null = null;
      if (strikeDelta !== 0 && existing.customerId) {
        const customer = await tx.customer.findUnique({
          where: { id: existing.customerId },
          select: { noShowStrikes: true },
        });
        if (customer) {
          noShowStrikes = Math.max(0, customer.noShowStrikes + strikeDelta);
          await tx.customer.update({
            where: { id: existing.customerId },
            data: { noShowStrikes },
          });
        }
      }

      const updated = await tx.appointment.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          ...timestamps,
        },
        include: {
          customer: { select: { noShowStrikes: true } },
        },
      });

      return {
        kind: "ok" as const,
        shopSlug: existing.shop.slug,
        data: {
          id: updated.id,
          status: updated.status,
          noShowStrikes: noShowStrikes ?? updated.customer?.noShowStrikes ?? 0,
        },
      };
    });

    if (result.kind === "not_found") {
      return Response.json(
        { error: "Appointment not found" },
        { status: 404, headers },
      );
    }
    if (result.kind === "blocked_invalid") {
      return Response.json(
        { error: "Time blocks can only be blocked or cancelled." },
        { status: 400, headers },
      );
    }
    if (result.kind === "not_block_invalid") {
      return Response.json(
        { error: "Only time blocks can be restored to blocked." },
        { status: 400, headers },
      );
    }
    revalidateAvailabilityCache(result.shopSlug);
    return Response.json(result.data, { status: 200, headers });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid request payload" },
        { status: 400, headers },
      );
    }
    console.error("Admin status update failed", error);
    return Response.json(
      { error: "Could not update status" },
      { status: 503, headers },
    );
  }
}
