export type MonthCursor = Date;

const dayMs = 24 * 60 * 60 * 1000;

export function getToday() {
  const now = new Date();
  return startOfDay(now);
}

export function startOfDay(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

export function startOfMonth(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), 1);
}

export function addMonths(value: Date, amount: number) {
  return new Date(value.getFullYear(), value.getMonth() + amount, 1);
}

export function addDays(value: Date, amount: number) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate() + amount);
}

export function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isSameMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function dateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatMonthTitle(value: Date) {
  return `${value.getFullYear()} 年 ${value.getMonth() + 1} 月`;
}

export function formatDateLabel(value: Date) {
  return `${value.getMonth() + 1} 月 ${value.getDate()} 日`;
}

export function formatCalendarRange(start: Date) {
  const end = addDays(start, 41);
  const short = (date: Date) => `${date.getMonth() + 1}月${date.getDate()}日`;
  return `${start.getFullYear()}年${short(start)} — ${end.getFullYear() !== start.getFullYear() ? `${end.getFullYear()}年` : ""}${short(end)}`;
}

export function formatWeekday(value: Date) {
  return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][value.getDay()];
}

export function getMonthWeeks(cursor: Date) {
  const first = startOfMonth(cursor);
  const gridStart = addDays(first, -first.getDay());
  const weeks: Date[][] = [];

  for (let week = 0; week < 6; week += 1) {
    const row: Date[] = [];
    for (let day = 0; day < 7; day += 1) {
      row.push(addDays(gridStart, week * 7 + day));
    }
    weeks.push(row);
  }

  return weeks;
}

export function getUpcomingWeeks(today: Date) {
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(today, week * 7 + day)));
}

export function daysBetween(start: Date, end: Date) {
  return Math.round((startOfDay(end).getTime() - startOfDay(start).getTime()) / dayMs);
}

export function isDateWithin(date: Date, start: Date, end: Date) {
  const target = startOfDay(date).getTime();
  return target >= startOfDay(start).getTime() && target <= startOfDay(end).getTime();
}
