import { CalendarEvent } from "./event.types";
import { eventEnd, isUpcomingEvent } from "./event.time";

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
