import { dateKey } from "../../utils/date";

// Keep the local clock and its offset so editing shows the same time and the
// deadline remains an absolute instant when the computer's time zone changes.
function localTimestamp(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  const offset = -date.getTimezoneOffset();
  return `${dateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${offset < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
}

export function remainingEventTimes(days: string, hours: string, now = new Date()) {
  if (![days, hours].every(value => /^\d+$/.test(value))) throw new Error("请填写剩余天数和小时（整数）");
  const dayCount = Number(days);
  const hourCount = Number(hours);
  if (hourCount > 23) throw new Error("小时请填写 0–23");
  if (!dayCount && !hourCount) throw new Error("剩余时间需大于 0");
  const end = new Date(now.getTime() + (dayCount * 24 + hourCount) * 3600000);
  if (!Number.isFinite(end.getTime()) || end.getFullYear() > 9999) throw new Error("剩余时间过长");
  return { startTime: localTimestamp(now), endTime: localTimestamp(end) };
}
