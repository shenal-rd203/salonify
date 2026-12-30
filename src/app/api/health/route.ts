import { logError } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const timestamp = new Date().toISOString();
  const whatsappMode = process.env.WHATSAPP_MODE === "live" ? "live" : "mock";
  const rateLimitBackend =
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
      ? "upstash"
      : "memory";

  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json(
      {
        status: "ok",
        db: "up",
        whatsappMode,
        rateLimitBackend,
        timestamp,
      },
      { status: 200, headers },
    );
  } catch (error) {
    logError("health_check_failed", error);
    return Response.json(
      {
        status: "degraded",
        db: "down",
        whatsappMode,
        rateLimitBackend,
        timestamp,
      },
      { status: 503, headers },
    );
  }
}
