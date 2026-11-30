import { CalendarEvent } from "./event.types";
import { ParsedQuickInput } from "../../utils/quickInputParser";

export function createCalendarEvent(input: ParsedQuickInput): CalendarEvent {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    ...input,
    timeInfo: input.endTime ? undefined : { kind: "milestone" },
    sourceType: "manual",
    createdAt: now,
    updatedAt: now
  };
}

export function updateCalendarEvent(existing: CalendarEvent, update: Partial<CalendarEvent>): CalendarEvent {
  return {
    ...existing,
    ...update,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString()
  };
}

export function getEventEndDate(event: CalendarEvent) {
  return event.endTime ? new Date(event.endTime) : new Date(event.startTime);
}
