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
}

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];

interface WeekEventSegment {
  event: CalendarEvent;
  startDate: Date;
  spanDays: number;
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

export function CalendarGrid({ today, startDate, selectedDate, events, onSelectDate }: CalendarGridProps) {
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
                    onInspectDate={onSelectDate}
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
  const candidates = events
    .map((event) => {
      if (!event.startTime || event.timeInfo?.kind === "unscheduled") return null;
      const start = startOfDay(parseDate(event.startTime.slice(0, 10)));
      // Unknown duration is not a six-week duration: show only the known opening day.
      const end = event.endTime && event.timeInfo?.kind !== "milestone" ? startOfDay(parseDate(event.endTime.slice(0, 10))) : start;
      const overlaps = start <= weekEnd && end >= weekStart;

      if (!overlaps) {
        return null;
      }

      const segmentStart = start < weekStart ? weekStart : start;
      const segmentEnd = end > weekEnd ? weekEnd : end;
      const startOffset = daysBetween(weekStart, segmentStart);
      const spanDays = daysBetween(segmentStart, addDays(segmentEnd, 1));

      return {
        event,
        startDate: segmentStart,
        spanDays,
        left: `${(startOffset / 7) * 100}%`,
        width: `${(spanDays / 7) * 100}%`,
        startOffset,
        endOffset: startOffset + spanDays,
        lane: 0,
        continuesBefore: start < weekStart,
        continuesAfter: end > weekEnd
      };
    })
    .filter((segment): segment is WeekEventSegment => Boolean(segment));

  // Preserve the shared sidebar order. Packing by start date changes game priority.
  const segments = candidates.map((segment, lane) => ({ ...segment, lane }));
  return { segments, laneCount: segments.length };
}
