import { ReactNode, useEffect, useMemo, useRef } from "react";
import { ChevronLeft, ChevronRight, LocateFixed, FolderOpen } from "lucide-react";
import { Button } from "../common/Button";
import { CalendarEvent } from "../../domain/event/event.types";
import { addDays, dateKey, formatCalendarRange, parseDate } from "../../utils/date";
import { CalendarGrid } from "./CalendarGrid";
import { QuickEntryDrawer } from "./QuickEntryDrawer";
import { StickyNote } from "../../domain/stickyNote/stickyNote.types";
import { stickyNoteToCalendarEvent } from "../../domain/stickyNote/stickyNote.service";

interface CalendarViewProps {
  today: Date;
  viewStart: Date;
  onNavigate(date: Date): void;
  selectedDate: Date;
  events: CalendarEvent[];
  stickyNotes: StickyNote[];
  onSelectDate(date: Date): void;
  onCreateEvent(event: CalendarEvent): Promise<void>;
  onNeedManualInput(initial: Partial<CalendarEvent>): void;
  onToday(): void;
  windowControls?: ReactNode;
  permanentNotes?: ReactNode;
  onOpenLibrary(): void;
  onInspectEvent(event: CalendarEvent, date: Date): void;
}

export function CalendarView({
  today,
  viewStart,
  onNavigate,
  selectedDate,
  events,
  stickyNotes,
  onSelectDate,
  onCreateEvent,
  onNeedManualInput,
  onToday,
  windowControls, permanentNotes, onOpenLibrary, onInspectEvent
}: CalendarViewProps) {
  const jumpRef = useRef<HTMLInputElement>(null);
  const viewKey = dateKey(viewStart);
  useEffect(() => {
    if (jumpRef.current && jumpRef.current.value !== viewKey) jumpRef.current.value = viewKey;
  }, [viewKey]);
  const calendarItems = useMemo(
    () => [...events, ...stickyNotes.filter(note => !note.pinned).map(stickyNoteToCalendarEvent)],
    [events, stickyNotes]
  );

  return (
    <section className="calendar-pane">
      {windowControls}
      <header className="calendar-header">
        <div data-drag-handle>
          <h1 data-drag-handle>{formatCalendarRange(viewStart)}</h1>
        </div>
        <div className="calendar-actions">
          <Button className="library-entry" onClick={onOpenLibrary}><FolderOpen size={15} />资料夹</Button>
          <input
            className="calendar-jump"
            ref={jumpRef}
            type="date"
            aria-label="跳转到日期"
            title="跳转到日期，可直接修改年份"
            min={dateKey(today)}
            max="9999-11-20"
            defaultValue={dateKey(viewStart)}
            onChange={(event) => {
              if (event.currentTarget.value && event.currentTarget.validity.valid) onNavigate(parseDate(event.currentTarget.value));
            }}
            onBlur={(event) => { event.currentTarget.value = dateKey(viewStart); }}
          />
          <Button aria-label="前六周" title="前六周" disabled={viewStart <= today} onClick={() => onNavigate(addDays(viewStart, -42))}>
            <ChevronLeft size={15} strokeWidth={1.8} />
          </Button>
          <Button onClick={onToday} className="today-button">
            <LocateFixed size={15} strokeWidth={1.8} />
            今天
          </Button>
          <Button aria-label="后六周" title="后六周" disabled={dateKey(viewStart) >= "9999-11-20"} onClick={() => onNavigate(addDays(viewStart, 42))}>
            <ChevronRight size={15} strokeWidth={1.8} />
          </Button>
        </div>
      </header>
      <CalendarGrid
        today={today}
        startDate={viewStart}
        selectedDate={selectedDate}
        events={calendarItems}
        onSelectDate={onSelectDate}
        onInspectEvent={onInspectEvent}
      />
      <QuickEntryDrawer onCreateEvent={onCreateEvent} onNeedManualInput={onNeedManualInput} />
      {permanentNotes}
    </section>
  );
}
