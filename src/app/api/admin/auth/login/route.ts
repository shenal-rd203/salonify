import { NextResponse } from "next/server";
import { buildSessionCookie, createAdminSession } from "@/lib/admin-auth";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const ip = getClientIp(request);
    const limit = await checkRateLimit(`admin-login:ip:${ip}`, 15, 300);
    if (!limit.allowed) return rateLimitExceededResponse(limit.retryAfterSec);

    const body = (await request.json()) as Record<string, unknown>;
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password || email.length > 200 || password.length > 200) {
      return NextResponse.json(
        { error: "Enter your email and password" },
        { status: 400, headers },
      );
    }

    const user = await prisma.adminUser.findUnique({ where: { email } });
    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401, headers },
      );
    }

    const session = await createAdminSession(user.id);
    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          shopId: user.shopId,
        },
      },
      { status: 200, headers },
    );
    response.cookies.set(buildSessionCookie(session.token, session.expiresAt));
    return response;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid login payload" },
        { status: 400, headers },
      );
    }
    console.error("Admin login failed", error);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 503, headers },
    );
  }
}
