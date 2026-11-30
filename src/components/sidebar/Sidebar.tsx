import { CalendarEvent, CalendarEventCategory } from "../../domain/event/event.types";
import { StickyNote } from "../../domain/stickyNote/stickyNote.types";
import { formatDateLabel, formatWeekday } from "../../utils/date";
import { FilterPanel } from "./FilterPanel";
import { EventList } from "./EventList";
import { StickyNoteList } from "./StickyNoteList";
import { GamePreset } from "../../domain/settings/settings.types";
import { GameActivities } from "../../domain/settings/gameActivity";

interface SidebarProps {
  now: Date;
  gameOrder: string[];
  gamePresets: GamePreset[];
  gameActivities: GameActivities;
  launching: string;
  onLaunch(id: string, target: "game" | "assistant"): void;
  onConfigure(id: string): void;
  highlight?: { id: string; nonce: number };
  today: Date;
  selectedDate: Date;
  filters: Record<CalendarEventCategory, boolean>;
  events: CalendarEvent[];
  stickyNotes: StickyNote[];
  onToggleFilter(category: CalendarEventCategory): void;
  onAddEvent(): void;
  onEditEvent(event: CalendarEvent): void;
  onDeleteEvent(id: string): void;
  onAddStickyNote(): void;
  onEditStickyNote(note: StickyNote): void;
  onDeleteStickyNote(id: string): void;
}

export function Sidebar({
  now,
  gameOrder,
  gamePresets, gameActivities, launching, onLaunch, onConfigure, highlight,
  today,
  selectedDate,
  filters,
  events,
  stickyNotes,
  onToggleFilter,
  onAddEvent,
  onEditEvent,
  onDeleteEvent,
  onAddStickyNote,
  onEditStickyNote,
  onDeleteStickyNote
}: SidebarProps) {
  return (
    <aside className="sidebar" tabIndex={0} aria-label="事项与便利贴">
      <div className="sidebar-scroll">
        <section className="sidebar-section selected-date-card" data-drag-handle>
          <span data-drag-handle>{formatWeekday(selectedDate)}</span>
          <strong data-drag-handle>{formatDateLabel(selectedDate)}</strong>
        </section>
        <FilterPanel filters={filters} onToggleFilter={onToggleFilter} />
        <EventList now={now} selectedDate={selectedDate} showGames={filters.game} highlight={highlight} events={events} gameOrder={gameOrder} gamePresets={gamePresets} gameActivities={gameActivities} launching={launching} onLaunch={onLaunch} onConfigure={onConfigure} onAdd={onAddEvent} onEdit={onEditEvent} onDelete={onDeleteEvent} />
        <StickyNoteList notes={stickyNotes} selectedDate={selectedDate} onAdd={onAddStickyNote} onEdit={onEditStickyNote} onDelete={onDeleteStickyNote} />
      </div>
    </aside>
  );
}
