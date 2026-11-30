import { CalendarEvent } from "./event.types";
import { eventEnd, isUpcomingEvent } from "./event.time";
import { dateKey } from "../../utils/date";

// Match the civil dates printed on the calendar, not the date being used for
// countdowns. Midnight is an exclusive end for timed events.
export function occursOnDate(event: CalendarEvent, date: Date): boolean {
  if (!event.startTime || event.timeInfo?.kind === "unscheduled") return false;
  const day = dateKey(date);
  const start = event.startTime.slice(0, 10);
  if (start > day) return false;
  if (event.timeInfo?.kind === "milestone") return start === day;
  if (!event.endTime) return event.timeInfo?.kind === "open" || start === day;
  const end = event.endTime.slice(0, 10);
  return event.allDay || !event.endTime.includes("T") ? end >= day
    : end > day || end === day && !/T00:00(?::00(?:\.0+)?)?(?:Z|[+-]\d\d:\d\d)?$/.test(event.endTime);
}

export function eventGroupKey(event: CalendarEvent) {
  return event.category === "game" ? `game:${event.gameName || ""}` : "work";
}

// Both the timeline and sidebar use preset order, then deadline within each game.
export function getActiveEvents(events: CalendarEvent[], gameOrder = ["鸣潮", "明日方舟", "终末地"], now = new Date()) {
  const rank = (event: CalendarEvent) => {
    if (event.category === "work") return gameOrder.length + 1;
    const index = gameOrder.indexOf(event.gameName || "");
    return index < 0 ? gameOrder.length : index;
  };
  return events.filter((event) => isUpcomingEvent(event, now)).sort((a, b) => {
    const groupComparison = rank(a) - rank(b) || eventGroupKey(a).localeCompare(eventGroupKey(b), "zh-CN");
    return groupComparison || eventEnd(a) - eventEnd(b) || a.title.localeCompare(b.title, "zh-CN");
  });
}
