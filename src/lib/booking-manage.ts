export type ModifyCheck =
  | { allowed: true; cutoffMins: number; minutesUntilStart: number }
  | {
      allowed: false;
      reason: "NOT_BOOKED" | "PAST_CUTOFF";
      cutoffMins: number;
      minutesUntilStart: number;
    };

export function canModifyAppointment(
  status: string,
  startTime: Date,
  cancelCutoffMins: number,
  now = new Date(),
): ModifyCheck {
  const cutoffMins = Math.max(0, cancelCutoffMins);
  const minutesUntilStart = (startTime.getTime() - now.getTime()) / 60_000;

  if (status !== "BOOKED") {
    return {
      allowed: false,
      reason: "NOT_BOOKED",
      cutoffMins,
      minutesUntilStart,
    };
  }

  if (minutesUntilStart < cutoffMins) {
    return {
      allowed: false,
      reason: "PAST_CUTOFF",
      cutoffMins,
      minutesUntilStart,
    };
  }

  return {
    allowed: true,
    cutoffMins,
    minutesUntilStart,
  };
}
