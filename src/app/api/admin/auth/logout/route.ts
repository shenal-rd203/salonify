import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  buildClearSessionCookie,
  deleteAdminSession,
} from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function POST() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    if (token) await deleteAdminSession(token);
  } catch (error) {
    console.error("Admin logout cleanup failed", error);
  }
  const response = NextResponse.json({ ok: true }, { status: 200, headers });
  response.cookies.set(buildClearSessionCookie());
  return response;
}
