import { getCurrentAdmin } from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const admin = await getCurrentAdmin();
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  }
  return Response.json({ user: admin }, { status: 200, headers });
}
