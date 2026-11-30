import { CalendarEvent } from "../../domain/event/event.types";
import { addDays, daysBetween, getUpcomingWeeks, parseDate, startOfDay } from "../../utils/date";
import { CalendarCell } from "./CalendarCell";
import { EventBar, eventLaneTop, eventLaneStep } from "./EventBar";

interface CalendarGridProps {
  today: Date;
  startDate: Date;
  selectedDate: Date;
  events: CalendarEvent[];
  onSelectDate(date: Date): void;
  onInspectEvent?(event: CalendarEvent, date: Date): void;
}

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];

interface WeekEventSegment {
  event: CalendarEvent;
  startDate: Date;
  spanDays: number;
  dayFraction: number;
  left: string;
  width: string;
  startOffset: number;
  endOffset: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

interface WeekEventLayout {
  segments: WeekEventSegment[];
  laneCount: number;
}

const baseWeekHeight = 52;

export function CalendarGrid({ today, startDate, selectedDate, events, onSelectDate, onInspectEvent }: CalendarGridProps) {
  const weeks = getUpcomingWeeks(startDate);

  return (
    <div className="calendar-grid-shell">
      <div className="weekday-row">
        {weeks[0].map((date) => weekdays[date.getDay()]).map((day) => (
          <div key={day}>{day}</div>
        ))}
      </div>
      <div className="month-grid">
        {weeks.map((week) => {
          const weekStart = week[0];
          const weekEnd = week[6];
          const weekKey = weekStart.toISOString();
          const weekBars = getWeekEventSegments(events, weekStart, weekEnd);
          const eventHeight = eventLaneTop + weekBars.laneCount * eventLaneStep + 2;
          const weekHeight = Math.max(baseWeekHeight, eventHeight);

          return (
            <div className="week-row" key={weekKey} style={{ height: `${weekHeight}px` }}>
              <div className="week-cells">
                {week.map((day) => (
                  <CalendarCell
                    key={day.toISOString()}
                    date={day}
                    today={today}
                    selectedDate={selectedDate}
                    onSelect={onSelectDate}
                  />
                ))}
              </div>
              <div className="event-bar-layer">
                {weekBars.segments.map((bar) => (
                  <EventBar
                    key={`${bar.event.id}-${bar.left}-${bar.width}`}
                    {...bar}
                    showLabel
                    onInspectDate={(date) => onInspectEvent ? onInspectEvent(bar.event, date) : onSelectDate(date)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function getWeekEventSegments(events: CalendarEvent[], weekStart: Date, weekEnd: Date): WeekEventLayout {
  const weekLength = daysBetween(weekStart, weekEnd) + 1;
  // Use the clock printed in the event (official times are UTC+8), just as the
  // editor does. Civil-day coordinates keep DST from stretching a calendar cell.
  const position = (value: string, withClock: boolean) => {
    const day = parseDate(value.slice(0, 10));
    if (Number.isNaN(day.getTime())) return NaN;
    const clock = withClock ? /T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value) : null;
    return daysBetween(weekStart, day) + (clock ? (+clock[1] * 3600 + +clock[2] * 60 + +(clock[3] || 0)) / 86400 : 0);
  };
  const candidates = events
    .map((event) => {
      if (!event.startTime || event.timeInfo?.kind === "unscheduled") return null;
      const duration = !!event.endTime && event.timeInfo?.kind !== "milestone";
      const start = position(event.startTime, duration && !event.allDay);
      // Date-only/all-day ends include that day; a timed end is an exclusive
      // boundary, so midnight never creates another day's/week's segment.
      const end = duration ? position(event.endTime!, !event.allDay) +
        (event.allDay || !event.endTime!.includes("T") ? 1 : 0) : start + 1;
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end <= 0 || start >= weekLength) return null;
      const startOffset = Math.max(0, start);
      const endOffset = Math.min(weekLength, end);
      const spanDays = endOffset - startOffset;

      return {
        event,
        startDate: addDays(startOfDay(weekStart), Math.floor(startOffset)),
        spanDays,
        dayFraction: startOffset - Math.floor(startOffset),
        left: `${(startOffset / 7) * 100}%`,
        width: `${(spanDays / 7) * 100}%`,
        startOffset,
        endOffset,
        lane: 0,
        continuesBefore: start < 0,
        continuesAfter: end > weekLength
      };
    })
    .filter((segment): segment is WeekEventSegment => Boolean(segment));

  // Preserve the shared sidebar order. Packing by start date changes game priority.
  const segments = candidates.map((segment, lane) => ({ ...segment, lane }));
  return { segments, laneCount: segments.length };
}
