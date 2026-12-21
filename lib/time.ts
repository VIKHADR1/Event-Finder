import { formatInTimeZone, fromZonedTime } from "date-fns-tz"
export const zone = process.env.NEXT_PUBLIC_CAMPUS_TIMEZONE || "Asia/Bangkok"
export const fmt = (value: Date | string, pattern: string) => formatInTimeZone(value, zone, pattern)
export const localTime = (input: string) => fromZonedTime(input, zone)
export function dayOffset(n: number, now = new Date()) {
  const date = new Date(fmt(now, "yyyy-MM-dd") + "T00:00:00Z")
  date.setUTCDate(date.getUTCDate() + n)
  return date.toISOString().slice(0, 10)
}
export const hours = (start: Date, end: Date) =>
  fmt(start, "h:mm a") +
  " – " +
  fmt(end, fmt(start, "yyyyMMdd") === fmt(end, "yyyyMMdd") ? "h:mm a" : "MMM d, h:mm a")
