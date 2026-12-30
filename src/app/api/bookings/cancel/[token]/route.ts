import { prisma } from "@/lib/prisma";
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  };
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token))
    return Response.json(
      { error: "Appointment not found" },
      { status: 404, headers },
    );
  try {
    const updated = await prisma.appointment.updateMany({
      where: {
        manageToken: token,
        status: { in: ["BOOKED", "IN_CHAIR", "NO_SHOW"] },
      },
      data: { status: "CANCELLED" },
    });
    if (updated.count)
      return Response.json({ status: "CANCELLED" }, { headers });
    const appointment = await prisma.appointment.findUnique({
      where: { manageToken: token },
      select: { status: true },
    });
    if (!appointment)
      return Response.json(
        { error: "Appointment not found" },
        { status: 404, headers },
      );
    if (appointment.status === "CANCELLED")
      return Response.json({ status: "CANCELLED" }, { headers });
    return Response.json(
      {
        error:
          "This appointment is already completed or is not a customer booking",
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
