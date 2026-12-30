export function shopTimeZone(slug: string) {
  const zones = JSON.parse(process.env.SHOP_TIME_ZONES || "{}");
  const zone =
    typeof zones?.[slug] === "string" && zones[slug].trim()
      ? zones[slug]
      : "Asia/Colombo";
  new Intl.DateTimeFormat("en", { timeZone: zone });
  return zone as string;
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
