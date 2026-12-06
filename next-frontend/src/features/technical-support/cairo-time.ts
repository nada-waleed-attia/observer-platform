export function cairoDateTime(value: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const part = (name: string) => parts.find(item => item.type === name)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function cairoInstant(local: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error("Enter a valid Cairo date and time.");
  const target = Date.parse(`${local}:00Z`);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt++) {
    const represented = Date.parse(`${cairoDateTime(new Date(guess).toISOString())}:00Z`);
    guess += target - represented;
  }
  if (cairoDateTime(new Date(guess).toISOString()) !== local) throw new Error("This Cairo time is unavailable. Choose another time.");
  return new Date(guess).toISOString();
}
