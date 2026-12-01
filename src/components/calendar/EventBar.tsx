import { CSSProperties, MouseEvent } from "react";
import { CalendarEvent } from "../../domain/event/event.types";
import { addDays } from "../../utils/date";
import { eventCategoryMeta, getEventAccent } from "../../utils/color";

export const eventLaneTop = 29;
export const eventLaneStep = 20;

interface EventBarProps {
  event: CalendarEvent;
  startDate: Date;
  spanDays: number;
  dayFraction: number;
  left: string;
  width: string;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
  showLabel: boolean;
  onInspectDate(date: Date): void;
}

export function EventBar({
  event,
  startDate,
  spanDays,
  dayFraction,
  left,
  width,
  lane,
  continuesBefore,
  continuesAfter,
  showLabel,
  onInspectDate
}: EventBarProps) {
  const inspectPointerDate = (pointerEvent: MouseEvent<HTMLButtonElement>) => {
    const bounds = pointerEvent.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1 - Number.EPSILON, (pointerEvent.clientX - bounds.left) / bounds.width));
    const dayOffset = pointerEvent.detail === 0 ? 0 : Math.floor(dayFraction + ratio * spanDays);
    onInspectDate(addDays(startDate, dayOffset));
  };

  return (
    <button
      type="button"
      className={`event-bar ${eventCategoryMeta[event.category].className} ${
        continuesBefore ? "continues-before" : ""
      } ${continuesAfter ? "continues-after" : ""} ${event.timeInfo?.kind === "open" && !event.endTime ? "is-open-ended" : ""} ${event.timeInfo?.kind === "milestone" ? "is-milestone" : ""}`}
      style={{
        left,
        width,
        top: `${eventLaneTop + lane * eventLaneStep}px`,
        "--event-color": getEventAccent(event),
        "--label-room": `${(100 - parseFloat(left)) / Math.max(Number.EPSILON, parseFloat(width)) * 100}%`
      } as CSSProperties}
      title={event.title}
      aria-label={`查看事项：${event.title}`}
      onClick={inspectPointerDate}
    >
      {showLabel ? (
        <span className="event-label">
          {event.title.replace(/ · /g, " ·\u00a0")}{event.timeInfo?.kind === "open" && !event.endTime ? " ·\u00a0开始" : ""}
        </span>
      ) : null}
      <span className="sr-only">{event.title}</span>
    </button>
  );
}
