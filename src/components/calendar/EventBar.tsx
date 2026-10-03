import { CSSProperties, PointerEvent, useRef } from "react";
import { CalendarEvent } from "../../domain/event/event.types";
import { addDays } from "../../utils/date";
import { eventCategoryMeta, getEventAccent } from "../../utils/color";

export const eventLaneTop = 29;
export const eventLaneStep = 18;

interface EventBarProps {
  event: CalendarEvent;
  startDate: Date;
  spanDays: number;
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
  left,
  width,
  lane,
  continuesBefore,
  continuesAfter,
  showLabel,
  onInspectDate
}: EventBarProps) {
  const lastInspectedOffset = useRef(-1);

  const inspectPointerDate = (pointerEvent: PointerEvent<HTMLButtonElement>) => {
    const bounds = pointerEvent.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(0.999, (pointerEvent.clientX - bounds.left) / bounds.width));
    const dayOffset = Math.floor(ratio * spanDays);

    if (dayOffset === lastInspectedOffset.current) return;
    lastInspectedOffset.current = dayOffset;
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
        "--event-color": getEventAccent(event)
      } as CSSProperties}
      title={`${event.title}${event.timeInfo?.kind === "milestone" ? " · 开放日（不表示持续时间）" : event.timeInfo?.kind === "open" && !event.endTime ? " · 仅标开始日，结束日期未明确" : ""}`}
      aria-label={`查看事项：${event.title}`}
      onPointerLeave={() => {
        lastInspectedOffset.current = -1;
      }}
      onFocus={() => onInspectDate(startDate)}
      onClick={inspectPointerDate}
    >
      {showLabel ? <span className="event-label">{event.title}{event.timeInfo?.kind === "open" && !event.endTime ? " · 开始" : ""}</span> : null}
      <span className="sr-only">{event.title}</span>
    </button>
  );
}
