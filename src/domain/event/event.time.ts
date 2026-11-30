import { CalendarEvent } from "./event.types";
import { addDays, parseDate } from "../../utils/date";

export function eventEnd(event: CalendarEvent): number {
  if (!event.endTime && (event.timeInfo?.kind === "open" || event.timeInfo?.kind === "unscheduled")) return Infinity;
  if (event.timeInfo?.kind === "milestone") return addDays(parseDate(event.startTime.slice(0, 10)), 1).getTime();
  if (event.allDay) return addDays(parseDate((event.endTime || event.startTime).slice(0, 10)), 1).getTime();
  return new Date(event.endTime || event.startTime).getTime();
}

export function isUpcomingEvent(event: CalendarEvent, now: Date): boolean {
  return !event.deletedAt && event.syncStatus !== "filtered" && eventEnd(event) > now.getTime();
}

export function formatCountdown(event: CalendarEvent, now: Date): string {
  if (event.timeInfo?.kind === "unscheduled") return "日期待公布";
  const start = new Date(event.startTime).getTime();
  const upcoming = start > now.getTime();
  if (!upcoming && event.timeInfo?.kind === "milestone") return event.sourceType === "game_source" ? "今日更新" : "今日事项";
  if (!upcoming && !event.endTime && event.timeInfo?.kind === "open") return event.timeInfo.endCondition === "version_end" ? "至本版本结束" : "结束日期待公布";
  const remaining = Math.max(0, (upcoming ? start : eventEnd(event)) - now.getTime());
  const hours = Math.floor(remaining / 3600000);
  const days = Math.floor(hours / 24);
  const duration = hours < 1 ? "不足1小时" : `${days ? `${days}天` : ""}${hours % 24 ? `${hours % 24}小时` : ""}`;
  return `${upcoming ? "距开始" : event.timeInfo?.endBasis === "stamina_supply" ? "预计剩余" : "剩余"}${duration}`;
}

export function isEndingSoon(event: CalendarEvent, now: Date): boolean {
  if ((!event.endTime && !event.allDay) || event.timeInfo?.kind === "milestone" || event.timeInfo?.kind === "unscheduled" || event.timeInfo?.kind === "open" && !event.endTime) return false;
  const remaining = eventEnd(event) - now.getTime();
  return !event.deletedAt && event.syncStatus !== "filtered" && new Date(event.startTime) <= now && remaining > 0 && remaining < 48 * 3600000;
}
