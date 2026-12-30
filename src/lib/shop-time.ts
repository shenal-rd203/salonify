export function shopTimeZone(slug: string, dbTimeZone?: string | null) {
  const zones = JSON.parse(process.env.SHOP_TIME_ZONES || "{}");
  const envZone =
    typeof zones?.[slug] === "string" && zones[slug].trim()
      ? zones[slug].trim()
      : null;
  const zone = envZone || dbTimeZone?.trim() || "Asia/Colombo";
  new Intl.DateTimeFormat("en", { timeZone: zone });
  return zone;
}

export function localDate(date: Date, timeZone: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}
