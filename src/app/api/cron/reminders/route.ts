import { timingSafeEqual } from "node:crypto";
import { runTwoHourReminders } from "@/lib/reminders";
import { getAppBaseUrl } from "@/lib/whatsapp";

export const runtime = "nodejs";

function isAuthorized(request: Request): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const configured = process.env.CRON_SECRET?.trim();
  const expected =
    configured || (process.env.NODE_ENV !== "production" ? "dev-cron-secret" : "");
  if (!expected) {
    return { ok: false, status: 503, error: "CRON_SECRET is not configured" };
  }

  const header = request.headers.get("authorization") ?? "";
  const prefix = "Bearer ";
  if (!header.startsWith(prefix)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  const provided = header.slice(prefix.length).trim();
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (
    expectedBuf.length !== providedBuf.length ||
    !timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

async function handle(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const auth = isAuthorized(request);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status, headers });
  }
  try {
    const summary = await runTwoHourReminders(getAppBaseUrl(request));
    return Response.json(summary, { status: 200, headers });
  } catch (error) {
    console.error("2h reminder cron failed", error);
    return Response.json(
      { error: "Reminder dispatch failed" },
      { status: 503, headers },
    );
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
